import { describe, expect, it } from "vitest";
import { changedMaterialOpportunityFields } from "./opportunities";

describe("changedMaterialOpportunityFields location changes", () => {
  it("marks each structured workplace location field as material", () => {
    const fields = [
      "townCity",
      "region",
      "countryCode",
      "workplaceLatitude",
      "workplaceLongitude",
    ];

    for (const field of fields) {
      expect(
        changedMaterialOpportunityFields(
          { [field]: null },
          { [field]: "changed" }
        )
      ).toContain(field);
    }
  });
});
