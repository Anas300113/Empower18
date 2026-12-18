import { describe, expect, it } from "vitest";
import {
  createJobPostingJsonLd,
  publicJobPosting,
  createPublicSitemap,
  escapeJsonLd,
  resolvePublicOrigin,
  type JobPostingCandidate,
} from "./seo";

const now = new Date("2026-12-11T12:00:00.000Z");
const currentJob: JobPostingCandidate = {
  id: "95d1c14f-ea72-4f8f-84a9-416e263ded0b",
  title: "Digital support assistant",
  description:
    "Support customers with everyday digital services, answer questions and help people use online tools safely. Full training and guidance are provided by the employer.",
  type: "full_time",
  status: "published",
  isPublished: true,
  classificationNeedsReview: false,
  publishedAt: "2026-11-01T00:00:00.000Z",
  applicationDeadlineAt: "2027-01-31T23:59:00.000Z",
  expiresAt: "2027-02-01T00:00:00.000Z",
  nextReviewAt: "2027-01-15T00:00:00.000Z",
  verifiedAt: "2026-12-01T00:00:00.000Z",
  verificationEvidence: "Reviewed employer's official vacancy page",
  canonicalUrl: "https://employer.example/jobs/digital-support",
  externalApplicationUrl: "https://employer.example/apply/digital-support",
  organisationName: "Example Employer",
  organisationWebsite: "https://employer.example/",
  location: "Warwick",
  district: "Warwick",
  sourceActive: true,
  sourceReliability: "healthy",
};

describe("public SEO safeguards", () => {
  it("accepts only an explicit HTTPS origin without credentials or path components", () => {
    expect(resolvePublicOrigin("https://jobs.example/")) .toBe("https://jobs.example");
    expect(resolvePublicOrigin("http://localhost:3000")).toBeNull();
    expect(resolvePublicOrigin("https://jobs.example/subpath")).toBeNull();
    expect(resolvePublicOrigin("https://user:pass@jobs.example")).toBeNull();
    expect(resolvePublicOrigin(undefined)).toBeNull();
  });

  it("creates a sitemap containing only canonical public landing and Explore routes", () => {
    const xml = createPublicSitemap("https://jobs.example");
    expect(xml).toContain("https://jobs.example/");
    expect(xml).toContain("https://jobs.example/app/explore");
    expect(xml).toContain("https://jobs.example/app/guides");
    expect(xml).not.toContain("/app/tracker");
    expect(xml).not.toContain("/app/opening/");
    expect(() => createPublicSitemap("http://localhost:3000")).toThrow(
      "A valid HTTPS public origin is required"
    );
  });

  it("preserves job metadata without sending private review fields to the browser", () => {
    const publicItem = { id: currentJob.id, jobPosting: publicJobPosting(currentJob, now) };
    expect(publicItem.jobPosting).not.toBeNull();
    expect(Object.keys(publicItem.jobPosting!).sort()).toEqual([
      "@context", "@type", "datePosted", "description", "directApply",
      "employmentType", "hiringOrganization", "jobLocation", "title", "validThrough",
    ]);
    const origin = "https://jobs.example";
    expect(createJobPostingJsonLd(publicItem, origin, now)).toEqual(
      createJobPostingJsonLd(currentJob, origin, now)
    );
    expect(createJobPostingJsonLd(publicItem, undefined, now)).toBeNull();
  });

  it("emits JobPosting only for a current, fully verified employment listing", () => {
    const jsonLd = createJobPostingJsonLd(
      currentJob,
      "https://jobs.example",
      now
    );
    expect(jsonLd).toMatchObject({
      "@type": "JobPosting",
      title: currentJob.title,
      employmentType: "FULL_TIME",
      directApply: false,
      url: `https://jobs.example/app/opening/${currentJob.id}`,
    });
    expect(jsonLd).not.toHaveProperty("applicationUrl");
  });

  it("uses the supplied country for remote-eligible non-GB locations", () => {
    const jsonLd = createJobPostingJsonLd(
      { ...currentJob, countryCode: "US", isRemoteEligible: true },
      "https://jobs.example",
      now
    );
    expect(jsonLd).toMatchObject({
      jobLocation: { address: { addressCountry: "US" } },
    });
  });

  it("does not invent a country for an unknown remote-eligible location", () => {
    const jsonLd = createJobPostingJsonLd(
      {
        ...currentJob,
        district: "Remote",
        location: "Remote",
        countryCode: null,
        isRemoteEligible: true,
      },
      "https://jobs.example",
      now
    );
    expect(jsonLd).not.toHaveProperty("jobLocation.address.addressCountry");
  });

  it.each([
    ["expired deadline", { applicationDeadlineAt: "2026-12-10T00:00:00.000Z" }],
    ["degraded source", { sourceReliability: "degraded" }],
    ["inactive source", { sourceActive: false }],
    ["missing verification evidence", { verificationEvidence: null }],
    ["missing canonical source", { canonicalUrl: null }],
    ["missing review date", { nextReviewAt: null }],
    ["overdue review", { nextReviewAt: "2026-12-10T00:00:00.000Z" }],
    ["classification under review", { classificationNeedsReview: true }],
    ["unsupported opportunity kind", { type: "volunteering" }],
    ["missing direct application link", { externalApplicationUrl: null }],
  ])("omits JobPosting for %s", (_reason, patch) => {
    const candidate = { ...currentJob, ...patch } as JobPostingCandidate;
    expect(createJobPostingJsonLd(candidate, "https://jobs.example", now)).toBeNull();
  });

  it("escapes script-opening characters in embedded JSON-LD", () => {
    expect(escapeJsonLd({ title: "</script><script>" })).toBe(
      '{"title":"\\u003c/script>\\u003cscript>"}'
    );
  });
});
