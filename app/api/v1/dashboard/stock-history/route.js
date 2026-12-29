import { getAuthContext } from "@/lib/server/auth-context";
import { errors, jsonResponse, readErrorResponse } from "@/lib/server/http";
import { toMaterial } from "@/lib/server/materials";

export async function GET() {
  const ctx = await getAuthContext();
  if (ctx.response) return ctx.response;

  const { data, error } = await ctx.supabase.rpc("dashboard_stock_history");
  if (error) return readErrorResponse(error);
  if (!Array.isArray(data?.materials) || !Array.isArray(data?.dates) || data.dates.length !== 7) {
    return errors.internal();
  }

  return jsonResponse({
    dates: data.dates,
    materials: data.materials.map((row) => ({ ...toMaterial(row), history: row.history })),
  });
}
