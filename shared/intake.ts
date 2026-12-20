import { z } from "zod";

export const listingTypes = [
  "apprenticeship",
  "internship",
  "traineeship",
  "part_time",
  "full_time",
  "volunteering",
  "work_experience",
] as const;
export const csvColumns = [
  "reference",
  "employer",
  "title",
  "description",
  "type",
  "location",
  "minAge",
  "maxAge",
  "deadline",
  "canonicalUrl",
  "applicationUrl",
] as const;
export const maxCsvBytes = 256 * 1024;
export const maxCsvRows = 50;
const plain = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine(value => !value.includes("\0"));
const link = plain(1024)
  .url()
  .refine(value => {
    if (!URL.canParse(value)) return false;
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.port &&
      !url.hash &&
      url.hostname.includes(".") &&
      !url.hostname.endsWith(".") &&
      !/^\d+(\.\d+){3}$/.test(url.hostname)
    );
  }, "Use a public HTTPS link without credentials or fragments.")
  .transform(value => new URL(value).href)
  .pipe(z.string().max(1024));
export const futureInstant = z.iso
  .datetime()
  .refine(
    value => Date.parse(value) > Date.now(),
    "Use a future date and time in UTC."
  );
const age = z.number().int().min(13).max(100);

export const listingSchema = z
  .strictObject({
    employer: plain(160),
    title: plain(255),
    description: plain(10000),
    type: z.enum(listingTypes),
    location: plain(255),
    minAge: age,
    maxAge: age,
    deadline: z.iso.datetime(),
    canonicalUrl: link,
    applicationUrl: link,
  })
  .refine(
    row => row.minAge <= row.maxAge && row.minAge <= 18 && row.maxAge >= 16,
    "The age range must include students aged 16, 17 or 18."
  );

export type ListingInput = z.infer<typeof listingSchema>;
export const employerInput = z
  .strictObject({
    listing: listingSchema,
    contactEmail: z.email().max(254),
    permissionConfirmed: z.literal(true),
    token: z.string().min(1).max(2048),
  })
  .refine(
    row => Date.parse(row.listing.deadline) > Date.now(),
    "Deadline must be in the future."
  );
export const reviewInput = z.strictObject({
  sourceId: z.uuid(),
  evidence: z
    .string()
    .trim()
    .min(20)
    .max(2000)
    .refine(value => !value.includes("\0")),
  nextReviewAt: futureInstant,
  permissionChecked: z.literal(true),
});
export type ReviewInput = z.infer<typeof reviewInput>;
