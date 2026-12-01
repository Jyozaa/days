import "server-only";
import { isValidISODate } from "../calendar";
export function configuration() {
  const birth = process.env.BIRTH_DATE || "",
    years = Number(process.env.LIFESPAN_YEARS || 85);
  if (
    !isValidISODate(birth) ||
    birth < "1900-01-01" ||
    birth > "2200-01-01" ||
    !Number.isInteger(years) ||
    years < 1 ||
    years > 120
  )
    throw new Error("Configure BIRTH_DATE and LIFESPAN_YEARS.");
  return { birth, years, timezone: "Europe/London" };
}
