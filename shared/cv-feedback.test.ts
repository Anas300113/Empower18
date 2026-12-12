import { describe, expect, it } from "vitest";
import { createEmptyCvContent } from "./cv";
import { getCvFeedback } from "./cv-feedback";

describe("getCvFeedback", () => {
  it("gives stable prompts for an empty document", () => {
    const first = getCvFeedback(createEmptyCvContent());
    expect(first.map(item => item.id)).toEqual([
      "name", "contact", "profile", "examples", "education",
    ]);
    expect(getCvFeedback(createEmptyCvContent())).toEqual(first);
    expect(first.every(item => item.tone === "helpful" || item.tone === "consider")).toBe(true);
  });

  it("asks for evidence where an experience item has no description", () => {
    const content = createEmptyCvContent("A Student");
    content.contactDetails.email = "student@example.test";
    content.personalProfile = "Interested in learning and helping a team.";
    content.education.push({
      id: "school", title: "Current studies", organisation: "School", startDate: "2024", endDate: "Present", description: "",
    });
    content.experience.push({
      id: "role", title: "Volunteer", organisation: "Community group", startDate: "2025", endDate: "2025", description: "",
    });
    expect(getCvFeedback(content).map(item => item.id)).toEqual(["evidence"]);
  });

  it("returns a factual review reminder when core sections are present", () => {
    const content = createEmptyCvContent("A Student");
    content.contactDetails.email = "student@example.test";
    content.personalProfile = "Interested in learning.";
    content.education.push({ id: "edu", title: "Studies", organisation: "School", startDate: "2024", endDate: "Present", description: "" });
    content.experience.push({ id: "work", title: "Work", organisation: "Shop", startDate: "2025", endDate: "2025", description: "Helped customers and organised stock." });
    expect(getCvFeedback(content)).toEqual([{
      id: "ready",
      tone: "helpful",
      message: "Your CV has the core sections. Check that every detail is accurate and relevant before sharing it.",
    }]);
  });
});
