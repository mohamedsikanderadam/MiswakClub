import { NextResponse } from "next/server";
import { z } from "zod";
import { isAuthenticated } from "@/lib/admin-auth";
import { confirmShipments } from "@/lib/reservations";

const confirmSchema = z.object({
  reservationIds: z.array(z.string().uuid()).min(1).max(100),
  shipmentBatch: z.string().trim().max(120).optional(),
});

export async function POST(request: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = confirmSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Select at least one reservation to confirm." },
      { status: 400 },
    );
  }

  try {
    const results = await confirmShipments(
      parsed.data.reservationIds,
      parsed.data.shipmentBatch,
    );
    return NextResponse.json({ ok: true, results });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Could not confirm shipments.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
