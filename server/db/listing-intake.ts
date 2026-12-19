import { createHash } from "node:crypto";
import { and, asc, eq, inArray, or } from "drizzle-orm";
import {
  listingSubmissions as submissions,
  opportunities,
  opportunitySources as sources,
} from "../../drizzle/schema";
import {
  listingSchema,
  type ListingInput,
  type ReviewInput,
} from "../../shared/intake";
import { permitted, permittedLinks } from "../_core/intakeSource";
import {
  invalidIntake,
  parsePartnerRows,
  type PartnerRow,
} from "../_core/partnerCsv";
import { getDb } from "./index";
import {
  requirePublicationSource,
  requirePublicationEvidence,
  PublicationValidationError,
  recordVerificationEvent,
  writeAudit,
} from "./opportunities";

async function database() {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  return db;
}
type Transaction = Parameters<
  Parameters<Awaited<ReturnType<typeof database>>["transaction"]>[0]
>[0];

export async function submitListing(
  listing: ListingInput,
  contactEmail: string
) {
  const db = await database();
  await db
    .insert(submissions)
    .values({
      origin: "employer",
      contactEmail,
      payload: listing,
      permissionConfirmed: true,
    });
  return { received: true };
}

export async function intakeQueue() {
  const db = await database();
  const rows = await db
    .select({
      id: submissions.id,
      payload: submissions.payload,
      contactEmail: submissions.contactEmail,
      opportunityId: submissions.opportunityId,
      status: submissions.status,
      origin: submissions.origin,
    })
    .from(submissions)
    .leftJoin(opportunities, eq(opportunities.id, submissions.opportunityId))
    .where(
      or(
        eq(submissions.status, "pending"),
        and(
          eq(submissions.status, "verified"),
          eq(opportunities.status, "pending_review")
        )
      )
    )
    .orderBy(asc(submissions.createdAt), asc(submissions.id))
    .limit(100);
  const partners = (
    await db.select().from(sources).where(eq(sources.isActive, true))
  )
    .filter(permitted)
    .map(
      ({
        id,
        name,
        rightsHolderName,
        permissionEvidenceReference,
        approvedDomains,
        approvedRecruitmentProviderDomains,
      }) => ({
        id,
        name,
        rightsHolderName,
        permissionEvidenceReference,
        approvedDomains,
        approvedRecruitmentProviderDomains,
      })
    );
  return {
    partners,
    rows: rows.map(row => ({
      ...row,
      payload: listingSchema.parse(row.payload),
    })),
  };
}

async function pending(tx: Transaction, id: string) {
  const [row] = await tx
    .select()
    .from(submissions)
    .where(eq(submissions.id, id))
    .for("update");
  if (
    !row ||
    row.status !== "pending" ||
    row.origin !== "employer" ||
    !row.permissionConfirmed
  )
    invalidIntake("Submission is no longer pending.");
  return row;
}
export async function rejectSubmission(
  actor: string,
  id: string,
  reason: string
) {
  const db = await database();
  await db.transaction(async tx => {
    await pending(tx, id);
    await tx
      .update(submissions)
      .set({
        status: "rejected",
        reviewedAt: new Date(),
        reviewedBy: actor,
        rejectionReason: reason,
      })
      .where(eq(submissions.id, id));
    await writeAudit(tx, actor, "listing.rejected", "listing_submission", id);
  });
}

function prepare(
  row: PartnerRow,
  review: ReviewInput,
  actor: string,
  source: typeof sources.$inferSelect,
  index: number
) {
  const { listing } = row;
  const prefix = "Listing " + (index + 1) + ": ";
  if (!permittedLinks(source, listing.canonicalUrl, listing.applicationUrl))
    invalidIntake(prefix + "check partner permission and approved domains.");
  const values = {
    title: listing.title,
    description: listing.employer + "\n\n" + listing.description,
    type: listing.type,
    location: listing.location,
    countryCode: "GB",
    district: null,
    isRemoteEligible: false,
    minAge: listing.minAge,
    maxAge: listing.maxAge,
    applicationDeadlineAt: new Date(listing.deadline),
    expiresAt: null,
    externalApplicationUrl: listing.applicationUrl,
    sourceId: source.id,
    sourceRecordId: row.reference,
    canonicalUrl: listing.canonicalUrl,
    verifiedAt: new Date(),
    verifiedBy: actor,
    verificationEvidence: review.evidence,
    nextReviewAt: new Date(review.nextReviewAt),
    classificationNeedsReview: false,
    status: "pending_review" as const,
    isPublished: false,
  };
  try {
    requirePublicationSource(values);
    requirePublicationEvidence(values, source);
  } catch (error) {
    if (error instanceof PublicationValidationError)
      invalidIntake(prefix + error.message);
    throw error;
  }
  return { listing, values };
}

type Batch = { csv: string; previewId?: string };
export async function reviewListings(
  actor: string,
  review: ReviewInput,
  input: Batch | { id: string }
) {
  const db = await database();
  return db.transaction(async tx => {
    const partner = "csv" in input;
    const rows = partner
      ? parsePartnerRows(input.csv)
      : [
          {
            reference: input.id,
            listing: listingSchema.parse((await pending(tx, input.id)).payload),
          },
        ];
    const [source] = await tx
      .select()
      .from(sources)
      .where(eq(sources.id, review.sourceId))
      .for("update");
    if (!source || !permitted(source))
      invalidIntake("Choose a healthy source with current permission.");
    const prepared = rows.map((row, index) =>
      prepare(row, review, actor, source, index)
    );
    const [duplicate] = await tx
      .select({ id: opportunities.id })
      .from(opportunities)
      .where(
        or(
          inArray(
            opportunities.canonicalUrl,
            rows.map(row => row.listing.canonicalUrl)
          ),
          and(
            eq(opportunities.sourceId, source.id),
            inArray(
              opportunities.sourceRecordId,
              rows.map(row => row.reference)
            )
          )
        )
      )
      .limit(1);
    if (duplicate)
      invalidIntake(
        "A listing already exists with this URL or partner reference."
      );
    if (partner) {
      const previewId = createHash("sha256")
        .update(JSON.stringify([actor, review, input.csv, source.updatedAt]))
        .digest("hex");
      if (!input.previewId) return { previewId, rows };
      if (previewId !== input.previewId)
        invalidIntake("Preview changed. Run the dry run again.");
    }
    for (const { listing, values } of prepared) {
      const [item] = await tx.insert(opportunities).values(values).returning();
      const decision = {
        status: "verified" as const,
        reviewedAt: new Date(),
        reviewedBy: actor,
        sourceId: source.id,
        opportunityId: item.id,
      };
      if (partner) {
        await tx
          .insert(submissions)
          .values({
            ...decision,
            origin: "partner",
            permissionConfirmed: true,
            payload: listing,
          });
      } else {
        await tx
          .update(submissions)
          .set(decision)
          .where(eq(submissions.id, input.id));
      }
      await recordVerificationEvent(
        tx,
        item,
        actor,
        "verified",
        review.evidence
      );
      await writeAudit(
        tx,
        actor,
        partner ? "listing.imported" : "listing.verified",
        "opportunity",
        item.id,
        { sourceId: source.id }
      );
    }
    return { previewId: null, rows };
  });
}
