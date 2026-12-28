import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

/**
 * Hybrid Street View image proxy:
 * 1. If the address has a rider-captured gate photo in Supabase Storage, streams that photo
 *    (ideal for Baridhara DOHS / Diplomatic Zone gates with missing Google Street View).
 * 2. Otherwise fetches Google Street View Static API server-side so your API key stays private.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ addressId: string }> }
) {
  const { addressId } = await context.params;

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  const { data: addr, error } = await supabase
    .from("addresses")
    .select("lat, lng, photo_url, sv_heading")
    .eq("id", addressId)
    .single();

  if (error || !addr) {
    return NextResponse.json({ error: "Address not found" }, { status: 404 });
  }

  // Prefer rider-captured gate photo when available
  if (addr.photo_url) {
    const { data: fileBlob, error: storageErr } = await supabase.storage
      .from("gate-photos")
      .download(addr.photo_url);

    if (!storageErr && fileBlob) {
      const arrayBuf = await fileBlob.arrayBuffer();
      return new NextResponse(arrayBuf, {
        headers: {
          "Content-Type": fileBlob.type || "image/jpeg",
          "Cache-Control": "public, max-age=86400, s-maxage=86400",
        },
      });
    }
  }

  // Fall back to Google Street View Static API
  const serverKey = process.env.GOOGLE_MAPS_SERVER_API_KEY;
  if (!serverKey) {
    return NextResponse.json(
      { error: "GOOGLE_MAPS_SERVER_API_KEY is not configured" },
      { status: 500 }
    );
  }

  const svUrl = new URL("https://maps.googleapis.com/maps/api/streetview");
  svUrl.searchParams.set("size", "640x400");
  svUrl.searchParams.set("location", `${addr.lat},${addr.lng}`);
  svUrl.searchParams.set("fov", "90");
  svUrl.searchParams.set("pitch", "0");
  svUrl.searchParams.set("source", "outdoor");
  if (typeof addr.sv_heading === "number") {
    svUrl.searchParams.set("heading", String(addr.sv_heading));
  }
  svUrl.searchParams.set("key", serverKey);

  const upstream = await fetch(svUrl.toString());
  if (!upstream.ok) {
    return NextResponse.json(
      { error: "Failed to fetch Street View imagery" },
      { status: 502 }
    );
  }

  const imageBuffer = await upstream.arrayBuffer();
  return new NextResponse(imageBuffer, {
    headers: {
      "Content-Type": upstream.headers.get("content-type") || "image/jpeg",
      "Cache-Control": "public, max-age=604800, s-maxage=604800",
    },
  });
}
