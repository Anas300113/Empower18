import type { CvDocumentContent } from "./cv";

export type CvFeedbackItem = {
  id: string;
  tone: "helpful" | "consider";
  message: string;
};

/** Rule-based prompts only; this does not grade quality or infer personal traits. */
export function getCvFeedback(content: CvDocumentContent): CvFeedbackItem[] {
  const feedback: CvFeedbackItem[] = [];
  if (!content.contactDetails.fullName.trim()) {
    feedback.push({
      id: "name",
      tone: "consider",
      message: "Add the name you want an employer or organiser to see.",
    });
  }
  if (!content.contactDetails.email.trim() && !content.contactDetails.phone.trim()) {
    feedback.push({
      id: "contact",
      tone: "consider",
      message: "Consider adding one safe way for an organisation to contact you.",
    });
  }
  if (!content.personalProfile.trim()) {
    feedback.push({
      id: "profile",
      tone: "helpful",
      message: "A short profile can explain what you are interested in and what you hope to learn.",
    });
  }
  const examples = [
    ...content.experience,
    ...content.projects,
    ...content.volunteering,
    ...content.leadership,
  ];
  if (!examples.length) {
    feedback.push({
      id: "examples",
      tone: "helpful",
      message: "Add an example from work, school, home, volunteering or a project when you are ready.",
    });
  } else if (examples.some(entry => !entry.description.trim())) {
    feedback.push({
      id: "evidence",
      tone: "helpful",
      message: "For an entry without details, add what you did, learned or contributed.",
    });
  }
  if (!content.education.length) {
    feedback.push({
      id: "education",
      tone: "helpful",
      message: "Add your current or recent education when it is relevant to the role.",
    });
  }
  if (!feedback.length) {
    feedback.push({
      id: "ready",
      tone: "helpful",
      message: "Your CV has the core sections. Check that every detail is accurate and relevant before sharing it.",
    });
  }
  return feedback;
}
