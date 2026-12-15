import { afterEach, describe, expect, it, vi } from "vitest";
import { AshbyConnector } from "./ashby";
import { GovUkConnector } from "./govuk";
import { GreenhouseConnector } from "./greenhouse";
import { LeverConnector } from "./lever";
import { WorkopiaConnector } from "./workopia";
import { resolveConnectorConfig } from "./registry";
import {
  automaticPublicationFailures,
  getManualSyncSkipReason,
  normalizeCountryCode,
  normalizeLocationLabel,
} from "./ingestion";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("country-code persistence normalization", () => {
  it.each([
    ["GB", "GB"],
    [" gb ", "GB"],
    ["GBR", null],
    ["123", null],
    ["", null],
    ["   ", null],
  ])("normalizes %j to %j", (input, expected) => {
    expect(normalizeCountryCode(input)).toBe(expected);
  });
});

describe("location-label persistence normalization", () => {
  it("trims and caps imported labels at 120 Unicode characters", () => {
    const normalized = normalizeLocationLabel(`  ${"a".repeat(119)}😀extra  `);

    expect(normalized).toBe(`${"a".repeat(119)}😀`);
    expect(Array.from(normalized ?? "")).toHaveLength(120);
    expect(normalizeLocationLabel("  \n  ")).toBeNull();
  });
});

describe("opportunity connector API contracts", () => {
  it("preserves the legacy Ashby board environment fallback for existing sources", () => {
    vi.stubEnv("ASHBY_BOARD_NAME", "legacy-board");
    expect(resolveConnectorConfig("ashby")).toMatchObject({
      boardName: "legacy-board",
    });
    expect(
      resolveConnectorConfig("ashby", { boardName: "" })
    ).toMatchObject({ boardName: "legacy-board" });
    expect(
      resolveConnectorConfig("ashby", { boardName: "per-source-board" })
    ).toMatchObject({ boardName: "per-source-board" });
    expect(
      new AshbyConnector(resolveConnectorConfig("ashby"))
    ).toBeInstanceOf(AshbyConnector);
  });

  it("auto-publishes only records that pass the source and legitimacy gates", () => {
    const source = {
      autoPublishEnabled: true,
      republishingPermissionEvidence:
        "Official terms permit reuse for discovery.",
      isActive: true,
      reliabilityStatus: "healthy",
      approvedDomains: ["acme.example"],
      approvedRecruitmentProviderDomains: [],
    } as any;
    const eligible = {
      title: "Engineering apprenticeship",
      description: "Paid training and a recognised qualification.",
      canonicalUrl: "https://jobs.acme.example/jobs/1",
      externalApplicationUrl: "https://careers.acme.example/apply/1",
      district: "Warwick",
      countryCode: "GB",
      isRemoteEligible: false,
      minAge: 16,
      maxAge: 18,
      applicationDeadlineAt: new Date("2027-01-05T12:00:00.000Z"),
      expiresAt: null,
      classificationNeedsReview: false,
    } as any;
    expect(
      automaticPublicationFailures(
        eligible,
        source,
        new Date("2026-12-05T12:00:00.000Z")
      )
    ).toEqual([]);
  });

  it("allows an explicitly UK-classified listing outside Warwickshire and rejects non-UK", () => {
    const source = {
      autoPublishEnabled: true,
      republishingPermissionEvidence: "Official terms permit reuse.",
      isActive: true,
      reliabilityStatus: "healthy",
      approvedDomains: ["acme.example"],
      approvedRecruitmentProviderDomains: [],
    } as any;
    const listing = {
      title: "London apprenticeship",
      description: "A suitable role.",
      canonicalUrl: "https://jobs.acme.example/2",
      externalApplicationUrl: "https://jobs.acme.example/apply/2",
      location: "London",
      countryCode: "GB",
      district: null,
      isRemoteEligible: false,
      minAge: 16,
      maxAge: 18,
      applicationDeadlineAt: new Date("2027-01-05T12:00:00Z"),
      expiresAt: null,
      classificationNeedsReview: false,
    } as any;
    expect(
      automaticPublicationFailures(
        listing,
        source,
        new Date("2026-12-05T12:00:00Z")
      )
    ).toEqual([]);
    expect(
      automaticPublicationFailures(
        { ...listing, countryCode: "US" },
        source,
        new Date("2026-12-05T12:00:00Z")
      )
    ).toContain("valid UK location or remote eligibility");
  });

  it("keeps records out of automatic publication when permission or URLs are missing", () => {
    const failures = automaticPublicationFailures(
      {
        title: "Role",
        description: "Description",
        canonicalUrl: null,
        externalApplicationUrl: null,
        district: "Warwick",
        isRemoteEligible: false,
        minAge: 16,
        maxAge: 18,
        applicationDeadlineAt: new Date("2027-01-05T12:00:00.000Z"),
        expiresAt: null,
        classificationNeedsReview: false,
      } as any,
      {
        autoPublishEnabled: true,
        republishingPermissionEvidence: null,
        isActive: true,
        reliabilityStatus: "healthy",
      } as any,
      new Date("2026-12-05T12:00:00.000Z")
    );
    expect(failures).toEqual(
      expect.arrayContaining([
        "written republishing permission evidence",
        "HTTPS canonical URL on an approved domain",
        "HTTPS application URL on an approved domain",
      ])
    );
  });

  it("rejects HTTP, lookalike, and unapproved recruitment domains", () => {
    const failures = automaticPublicationFailures(
      {
        title: "Role",
        description: "Description",
        canonicalUrl: "https://acmee.example/jobs/1",
        externalApplicationUrl: "https://apply-unknown.example/1",
        district: "Warwick",
        isRemoteEligible: false,
        minAge: 16,
        maxAge: 18,
        applicationDeadlineAt: new Date("2027-01-05T12:00:00.000Z"),
        expiresAt: null,
        classificationNeedsReview: false,
      } as any,
      {
        autoPublishEnabled: true,
        republishingPermissionEvidence: "Written permission",
        isActive: true,
        reliabilityStatus: "healthy",
        approvedDomains: ["acme.example"],
        approvedRecruitmentProviderDomains: ["jobs.greenhouse.io"],
      } as any,
      new Date("2026-12-05T12:00:00.000Z")
    );
    expect(failures).toEqual(
      expect.arrayContaining([
        "non-authoritative or suspicious canonical domain",
        "HTTPS application URL on an approved domain",
      ])
    );
  });

  it("classifies manual sources as skipped rather than connector-syncable", () => {
    expect(
      getManualSyncSkipReason({
        manualOnly: true,
        type: "manual",
        connectorId: null,
      })
    ).toBe("manual_source");
    expect(
      getManualSyncSkipReason({
        manualOnly: false,
        type: "api",
        connectorId: null,
      })
    ).toBe("manual_only_no_connector");
    expect(
      getManualSyncSkipReason({
        manualOnly: false,
        type: "api",
        connectorId: "workopia",
      })
    ).toBeNull();
  });

  it("maps active Workopia listings into canonical opportunities", async () => {
    const request = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          meta: { as_of: "2026-11-29" },
          listings: [
            {
              id: "workopia-1",
              source: "Workopia",
              company_name: "Example Ltd",
              company_hi_slug: "example-ltd",
              title: "Digital Technology Apprenticeship",
              location: "London",
              skills: "Python, SQL",
              sponsorship: false,
              hot: false,
              date_posted: "2026-11-28T10:00:00.000Z",
              active: true,
              url: "https://workopia.io/jobs/workopia-1",
              category: "grad",
              tier: "Graduate",
              salary_display: "£25,000",
            },
          ],
        })
      )
    );
    vi.stubGlobal("fetch", request);

    const result = await new WorkopiaConnector().fetchOpportunities();

    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({
      sourceRecordId: "workopia-1",
      type: "apprenticeship",
      route: "Apprenticeship",
      organisationName: "Example Ltd",
      salaryMin: 25000,
      requiredSkills: ["Python", "SQL"],
      location: "London",
      isRemoteEligible: false,
    });
    expect(result.items[0].townCity).toBeUndefined();
    expect(result.items[0].countryCode).toBeUndefined();
    expect(result.items[0].applicationOpensAt).toBeNull();
    expect(request).toHaveBeenCalledWith(
      expect.stringContaining(
        "raw.githubusercontent.com/workopia/UK-Graduate-Jobs"
      ),
      expect.objectContaining({ headers: { Accept: "application/json" } })
    );
  });

  it("preserves salary ranges and flags unknown Workopia classifications", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            meta: {},
            listings: [
              {
                id: "workopia-unknown",
                company_name: "Example Ltd",
                title: "Customer Support Specialist",
                location: "Warwick",
                active: true,
                url: "https://workopia.io/jobs/workopia-unknown",
                tier: "Graduate",
                salary_display: "£24,000 - £28,500",
              },
            ],
          })
        )
      )
    );
    const result = await new WorkopiaConnector().fetchOpportunities();
    expect(result.items[0]).toMatchObject({
      salaryMin: 24000,
      salaryMax: 28500,
      classificationNeedsReview: true,
      applicationOpensAt: null,
    });
  });

  it("treats only an explicit Workopia Remote location as remote eligible", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            meta: {},
            listings: [
              {
                id: "hybrid-role",
                company_name: "Example Ltd",
                title: "Apprentice",
                location: "Hybrid - Manchester",
                active: true,
                url: "https://workopia.io/jobs/hybrid-role",
              },
              {
                id: "remote-role",
                company_name: "Example Ltd",
                title: "Apprentice",
                location: "Remote - UK",
                active: true,
                url: "https://workopia.io/jobs/remote-role",
              },
            ],
          })
        )
      )
    );

    const result = await new WorkopiaConnector().fetchOpportunities();
    expect(result.items.map(item => item.isRemoteEligible)).toEqual([
      false,
      true,
    ]);
    expect(result.items.map(item => item.countryCode)).toEqual([
      undefined,
      undefined,
    ]);
  });

  it("rejects Workopia listings outside the approved jobs host and path", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            meta: {},
            listings: [
              {
                id: "bad-url",
                company_name: "Example Ltd",
                title: "Apprentice",
                url: "https://evil.example/jobs/bad-url",
              },
            ],
          })
        )
      )
    );
    await expect(
      new WorkopiaConnector().fetchOpportunities()
    ).rejects.toThrow();
  });

  it("requires explicit public identifiers for board connectors", () => {
    expect(() => new GreenhouseConnector({})).toThrow("GREENHOUSE_BOARD_TOKEN");
    expect(() => new AshbyConnector({})).toThrow(
      "per-source connectorConfig.boardName"
    );
    expect(() => new LeverConnector({})).toThrow("LEVER_COMPANY");
    expect(() => new GovUkConnector({})).toThrow("GOVUK_API_KEY");
  });

  it("maps Greenhouse location metadata without inferring it from display text", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            jobs: [
              {
                id: 77,
                title: "Engineering apprentice",
                absolute_url: "https://boards.greenhouse.io/example/jobs/77",
                content: "Role details",
                location: { name: "Birmingham" },
                updated_at: "2026-12-01T10:00:00Z",
                metadata: {
                  townCity: "Birmingham",
                  region: "West Midlands",
                  countryCode: "GB",
                  workplaceLatitude: 52.4862,
                  workplaceLongitude: -1.8904,
                },
              },
            ],
          })
        )
      )
    );

    const result = await new GreenhouseConnector({
      boardToken: "example",
    }).fetchOpportunities();
    expect(result.items[0]).toMatchObject({
      location: "Birmingham",
      townCity: "Birmingham",
      region: "West Midlands",
      countryCode: "GB",
      workplaceLatitude: 52.4862,
      workplaceLongitude: -1.8904,
      isRemoteEligible: false,
    });
  });

  it("nulls both Greenhouse coordinates when metadata contains only one coordinate", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            jobs: [
              {
                id: 78,
                title: "Engineering apprentice",
                absolute_url: "https://boards.greenhouse.io/example/jobs/78",
                content: "Role details",
                location: { name: "Birmingham" },
                updated_at: "2026-12-01T10:00:00Z",
                metadata: { workplaceLatitude: 52.4862 },
              },
            ],
          })
        )
      )
    );

    const result = await new GreenhouseConnector({
      boardToken: "example",
    }).fetchOpportunities();
    expect(result.items[0]).toMatchObject({
      workplaceLatitude: null,
      workplaceLongitude: null,
    });
  });

  it("nulls both Greenhouse coordinates when either coordinate is out of range", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            jobs: [
              { latitude: 91, longitude: 10 },
              { latitude: 52, longitude: -181 },
              { latitude: -91, longitude: 181 },
            ].map(({ latitude, longitude }, index) => ({
              id: 80 + index,
              title: "Engineering apprentice",
              absolute_url: `https://boards.greenhouse.io/example/jobs/${80 + index}`,
              content: "Role details",
              location: { name: "Birmingham" },
              updated_at: "2026-12-01T10:00:00Z",
              metadata: {
                workplaceLatitude: latitude,
                workplaceLongitude: longitude,
              },
            })),
          })
        )
      )
    );

    const result = await new GreenhouseConnector({
      boardToken: "example",
    }).fetchOpportunities();
    expect(result.items).toHaveLength(3);
    for (const item of result.items) {
      expect(item.workplaceLatitude).toBeNull();
      expect(item.workplaceLongitude).toBeNull();
    }
  });

  it("accepts latitude and longitude values at their geographic boundaries", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            jobs: [
              {
                id: 83,
                title: "Engineering apprentice",
                absolute_url: "https://boards.greenhouse.io/example/jobs/83",
                content: "Role details",
                location: { name: "Birmingham" },
                updated_at: "2026-12-01T10:00:00Z",
                metadata: { workplaceLatitude: -90, workplaceLongitude: 180 },
              },
            ],
          })
        )
      )
    );

    const result = await new GreenhouseConnector({
      boardToken: "example",
    }).fetchOpportunities();
    expect(result.items[0]).toMatchObject({
      workplaceLatitude: -90,
      workplaceLongitude: 180,
    });
  });

  it("filters unlisted Ashby jobs and uses the public GET contract", async () => {
    const request = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          jobs: [
            {
              title: "Listed apprentice",
              jobUrl: "https://jobs.example/listed",
              isListed: true,
              publishedAt: "2021-04-30T16:21:55.393+00:00",
              isRemote: true,
              workplaceType: "Hybrid",
              descriptionPlain: "A listed role",
            },
            {
              title: "Hidden role",
              jobUrl: "https://jobs.example/hidden",
              isListed: false,
            },
          ],
        })
      )
    );
    vi.stubGlobal("fetch", request);

    const result = await new AshbyConnector({
      boardName: "example",
    }).fetchOpportunities();

    expect(result.items).toHaveLength(1);
    expect(result.items[0].canonicalUrl).toBe("https://jobs.example/listed");
    expect(result.items[0].isRemoteEligible).toBe(false);
    expect(result.items[0].deliveryMethod).toBe("Hybrid");
    expect(request.mock.calls[0][0]).toBe(
      "https://api.ashbyhq.com/posting-api/job-board/example?includeCompensation=false"
    );
  });

  it("uses Lever skip and limit pagination", async () => {
    const request = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify([
          {
            id: "lever-1",
            text: "Role",
            title: "Apprentice",
            descriptionPlain: "Description",
            description: null,
            categories: null,
            location: "Remote - UK",
            applyUrl: "https://jobs.example/apply",
            updatedAt: null,
            createdAt: null,
          },
        ])
      )
    );
    vi.stubGlobal("fetch", request);

    const result = await new LeverConnector({
      company: "example",
    }).fetchOpportunities({
      sourceId: "source-test",
      cursor: "50",
      pageSize: 1,
    });

    const url = new URL(request.mock.calls[0][0]);
    expect(url.searchParams.get("skip")).toBe("50");
    expect(url.searchParams.get("limit")).toBe("1");
    expect(result.hasMore).toBe(true);
    expect(result.nextCursor).toBe("51");
    expect(result.items[0].isRemoteEligible).toBe(true);
    expect(result.items[0].countryCode).toBeUndefined();
  });

  it("sends GOV.UK API v2 authentication and version headers", async () => {
    const request = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          vacancies: [
            {
              vacancyReference: "UK-123",
              title: "Engineering apprentice",
              fullDescription: "<p>Full advert description</p>",
              vacancyUrl:
                "https://www.findapprenticeship.service.gov.uk/v/UK-123",
              applicationUrl: "https://apply.example/UK-123",
              employerName: "Example Engineering",
              employerWebsiteUrl: "https://example.org",
              addressLine1: "1 High Street",
              addressLine4: "Warwickshire",
              postcode: "CV1 1AA",
              wageAmount: 18000,
              wageUnit: "Annually",
              wageAdditionalInformation: "Plus benefits",
              apprenticeshipLevel: "Level 3",
              workingWeekDescription: "Monday to Friday",
            },
          ],
          total: 1,
          totalFiltered: 1,
          totalPages: 1,
        })
      )
    );
    vi.stubGlobal("fetch", request);

    const result = await new GovUkConnector({
      apiKey: "test-key",
    }).fetchOpportunities();

    expect(String(request.mock.calls[0][0])).toContain("/vacancies/vacancy");
    expect(request.mock.calls[0][1].headers).toMatchObject({
      "Ocp-Apim-Subscription-Key": "test-key",
      "X-Version": "2",
    });
    expect(result.items[0]).toMatchObject({
      sourceRecordId: "UK-123",
      canonicalUrl: "https://www.findapprenticeship.service.gov.uk/v/UK-123",
      externalApplicationUrl: "https://apply.example/UK-123",
      organisationName: "Example Engineering",
      qualificationRequirements: "Level 3",
    });
    expect(result.items[0].description).toBe("Full advert description");
    expect(result.items[0].compensationText).toContain("Plus benefits");
  });
});
