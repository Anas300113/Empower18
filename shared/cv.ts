import { z } from "zod";

export const cvTemplateSchema = z.enum(["clean", "classic", "compact"]);
export type CvTemplate = z.infer<typeof cvTemplateSchema>;

export const cvEntrySchema = z.object({
  id: z.string().min(1).max(80),
  title: z.string().max(160),
  organisation: z.string().max(160),
  startDate: z.string().max(40),
  endDate: z.string().max(40),
  description: z.string().max(2000),
});
export type CvEntry = z.infer<typeof cvEntrySchema>;

export const cvDocumentContentSchema = z.object({
  personalProfile: z.string().max(3000),
  contactDetails: z.object({
    fullName: z.string().max(160),
    email: z.string().max(320),
    phone: z.string().max(80),
    location: z.string().max(160),
    website: z.string().max(320),
  }),
  education: z.array(cvEntrySchema).max(20),
  qualifications: z.array(z.string().max(160)).max(40),
  skills: z.array(z.string().max(100)).max(60),
  experience: z.array(cvEntrySchema).max(20),
  projects: z.array(cvEntrySchema).max(20),
  volunteering: z.array(cvEntrySchema).max(20),
  leadership: z.array(cvEntrySchema).max(20),
  achievements: z.array(z.string().max(300)).max(40),
  interests: z.array(z.string().max(160)).max(40),
});
export type CvDocumentContent = z.infer<typeof cvDocumentContentSchema>;

export const cvDocumentSchema = z.object({
  title: z.string().trim().min(1).max(120),
  template: cvTemplateSchema,
  content: cvDocumentContentSchema,
});
export type CvDocumentInput = z.infer<typeof cvDocumentSchema>;

export function createEmptyCvContent(fullName = ""): CvDocumentContent {
  return {
    personalProfile: "",
    contactDetails: {
      fullName,
      email: "",
      phone: "",
      location: "",
      website: "",
    },
    education: [],
    qualifications: [],
    skills: [],
    experience: [],
    projects: [],
    volunteering: [],
    leadership: [],
    achievements: [],
    interests: [],
  };
}

export function createEmptyCvDocument(fullName = ""): CvDocumentInput {
  return {
    title: "My CV",
    template: "clean",
    content: createEmptyCvContent(fullName),
  };
}
