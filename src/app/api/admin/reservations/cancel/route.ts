import { NextResponse } from "next/server";
import { z } from "zod";
import { isAuthenticated } from "@/lib/admin-auth";
import { cancelReservation } from "@/lib/reservations";

const cancelSchema = z.object({
  reservationId: z.string().uuid(),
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

  const parsed = cancelSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid reservation ID." },
      { status: 400 },
    );
  }

  const ok = await cancelReservation(parsed.data.reservationId);
  if (!ok) {
    return NextResponse.json(
      { error: "Could not cancel reservation." },
      { status: 500 },
    );
  }

  return NextResponse.json({ ok: true });
}
