export function GET() {
  return Response.json({ error: { code: "SOURCE_RETIRED", message: "The former import pilot has been retired. Use the BPS export catalog." } }, { status: 410, headers: { "Cache-Control": "no-store" } });
}
