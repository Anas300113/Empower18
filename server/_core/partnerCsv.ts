import Papa from "papaparse";
import { TRPCError } from "@trpc/server";
import {
  csvColumns,
  listingSchema,
  maxCsvBytes,
  maxCsvRows,
  type ListingInput,
} from "../../shared/intake";

export function invalidIntake(message: string): never {
  throw new TRPCError({ code: "BAD_REQUEST", message });
}
export type PartnerRow = { reference: string; listing: ListingInput };
export function parsePartnerRows(csv: string): PartnerRow[] {
  if (Buffer.byteLength(csv, "utf8") > maxCsvBytes)
    invalidIntake("CSV exceeds 256 KiB.");
  const parsed = Papa.parse<string[]>(csv, {
    delimiter: ",",
    skipEmptyLines: true,
    preview: maxCsvRows + 2,
  });
  if (parsed.errors.length)
    invalidIntake("Invalid CSV quoting. Check the file and retry.");
  const [headers, ...rows] = parsed.data;
  if (
    headers?.length !== csvColumns.length ||
    csvColumns.some((key, i) => headers[i] !== key)
  )
    invalidIntake("Use the exact CSV header and column order shown.");
  if (!rows.length || rows.length > maxCsvRows)
    invalidIntake("Import 1 to 50 rows at a time.");
  const refs = new Set<string>(),
    urls = new Set<string>();
  return rows.map((cells, index) => {
    const prefix = "Record " + (index + 1) + ": ";
    if (
      cells.length !== csvColumns.length ||
      cells.some(cell => /^[=+@-]/.test(cell.trim()))
    )
      invalidIntake(prefix + "unexpected column count or spreadsheet formula.");
    const [
      reference,
      employer,
      title,
      description,
      type,
      location,
      min,
      max,
      deadline,
      canonicalUrl,
      applicationUrl,
    ] = cells;
    if (!/^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,119}$/.test(reference))
      invalidIntake(prefix + "invalid partner reference.");
    if (!/^\d{2,3}$/.test(min) || !/^\d{2,3}$/.test(max))
      invalidIntake(prefix + "use integer ages.");
    const listing = listingSchema.safeParse({
      employer,
      title,
      description,
      type,
      location,
      minAge: Number(min),
      maxAge: Number(max),
      deadline,
      canonicalUrl,
      applicationUrl,
    });
    if (!listing.success)
      invalidIntake(
        prefix +
          "check " +
          String(listing.error.issues[0].path[0] ?? "age range") +
          "."
      );
    if (refs.has(reference) || urls.has(listing.data.canonicalUrl))
      invalidIntake(prefix + "duplicate reference or canonical URL.");
    refs.add(reference);
    urls.add(listing.data.canonicalUrl);
    return { reference, listing: listing.data };
  });
}
