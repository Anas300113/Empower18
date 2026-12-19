import { eq, inArray } from "drizzle-orm";
import {
  applicationEvents,
  applicationTasks,
  cvDocuments,
  ucasDrafts,
  displayPreferences,
  mentoringRequests,
  notificationPreferences,
  notifications,
  opportunities,
  pathwayPlans,
  profiles,
  resumes,
  savedOpportunities,
  studentApplications,
  studentProfiles,
} from "../../drizzle/schema";
import { getDb } from "./index";

/**
 * Export application-managed data for one authenticated owner. Authentication
 * records, operational logs, database internals, and binary resume contents are
 * deliberately outside this application export.
 */
export async function getAccountDataExport(userId: string) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");

  const [profileRows, studentProfileRows, savedRows, applicationRows, cvRows, ucasRows,
    pathwayRows, mentoringRows, displayRows, preferenceRows, notificationRows, resumeRows] =
    await Promise.all([
      db.select().from(profiles).where(eq(profiles.userId, userId)),
      db.select().from(studentProfiles).where(eq(studentProfiles.userId, userId)),
      db.select().from(savedOpportunities).where(eq(savedOpportunities.userId, userId)),
      db.select({
        application: studentApplications,
        opportunity: {
          id: opportunities.id,
          title: opportunities.title,
          status: opportunities.status,
          location: opportunities.location,
          applicationDeadlineAt: opportunities.applicationDeadlineAt,
          externalApplicationUrl: opportunities.externalApplicationUrl,
          canonicalUrl: opportunities.canonicalUrl,
        },
      }).from(studentApplications)
        .innerJoin(opportunities, eq(opportunities.id, studentApplications.opportunityId))
        .where(eq(studentApplications.userId, userId)),
      db.select().from(cvDocuments).where(eq(cvDocuments.userId, userId)),
      db.select().from(ucasDrafts).where(eq(ucasDrafts.userId, userId)),
      db.select().from(pathwayPlans).where(eq(pathwayPlans.userId, userId)),
      db.select().from(mentoringRequests).where(eq(mentoringRequests.userId, userId)),
      db.select().from(displayPreferences).where(eq(displayPreferences.userId, userId)),
      db.select().from(notificationPreferences).where(eq(notificationPreferences.userId, userId)),
      db.select().from(notifications).where(eq(notifications.userId, userId)),
      db.select({
        id: resumes.id,
        fileName: resumes.fileName,
        contentType: resumes.contentType,
        fileSizeBytes: resumes.fileSizeBytes,
        isDefault: resumes.isDefault,
        createdAt: resumes.createdAt,
        updatedAt: resumes.updatedAt,
      }).from(resumes).where(eq(resumes.userId, userId)),
    ]);

  const applicationIds = applicationRows.map(row => row.application.id);
  const [tasks, events] = applicationIds.length
    ? await Promise.all([
        db.select().from(applicationTasks).where(inArray(applicationTasks.applicationId, applicationIds)),
        db.select().from(applicationEvents).where(inArray(applicationEvents.applicationId, applicationIds)),
      ])
    : [[], []];

  const savedOpportunityIds = savedRows.map(row => row.opportunityId);
  const savedOpportunityRows = savedOpportunityIds.length
    ? await db.select({
        id: opportunities.id,
        title: opportunities.title,
        status: opportunities.status,
        location: opportunities.location,
        applicationDeadlineAt: opportunities.applicationDeadlineAt,
        externalApplicationUrl: opportunities.externalApplicationUrl,
        canonicalUrl: opportunities.canonicalUrl,
      }).from(opportunities).where(inArray(opportunities.id, savedOpportunityIds))
    : [];
  const savedOpportunityById = new Map(savedOpportunityRows.map(item => [item.id, item]));
  const tasksByApplication = new Map<string, typeof tasks>();
  for (const task of tasks) {
    const group = tasksByApplication.get(task.applicationId) ?? [];
    group.push(task);
    tasksByApplication.set(task.applicationId, group);
  }
  const eventsByApplication = new Map<string, typeof events>();
  for (const event of events) {
    const group = eventsByApplication.get(event.applicationId) ?? [];
    group.push(event);
    eventsByApplication.set(event.applicationId, group);
  }

  return {
    format: "empower18-account-export",
    version: 1,
    generatedAt: new Date().toISOString(),
    scope: "Application-managed account data. This does not include Supabase authentication records, operational logs, backups, or binary file contents.",
    profile: profileRows,
    studentProfile: studentProfileRows,
    savedOpportunities: savedRows.map(saved => ({
      ...saved,
      opportunity: savedOpportunityById.get(saved.opportunityId) ?? null,
    })),
    applications: applicationRows.map(({ application, opportunity }) => ({
      ...application,
      opportunity,
      tasks: tasksByApplication.get(application.id) ?? [],
      events: eventsByApplication.get(application.id) ?? [],
    })),
    cvDocuments: cvRows,
    ucasDrafts: ucasRows,
    pathwayPlans: pathwayRows,
    mentoringRequests: mentoringRows,
    displayPreferences: displayRows,
    notificationPreferences: preferenceRows,
    notifications: notificationRows,
    resumeMetadata: resumeRows,
  };
}
