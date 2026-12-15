import { NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/admin-auth";
import { loadReservations, reservationsToCsv } from "@/lib/reservations";

export async function GET() {
  if (!(await isAuthenticated())) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const { configured, reservations } = await loadReservations();
  if (!configured) {
    return new NextResponse("Supabase is not configured", { status: 503 });
  }

  const csv = reservationsToCsv(reservations);
  const stamp = new Date().toISOString().slice(0, 10);
  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="miswak-club-reservations-${stamp}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
