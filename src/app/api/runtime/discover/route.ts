import { NextResponse } from "next/server";
import { discoverLocalEnvironment } from "@/lib/engine/discovery";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const data = await discoverLocalEnvironment();
    return NextResponse.json(data, { status: 200 });
  } catch (error) {
    return NextResponse.json(
      {
        error: "Yerel ortam taraması sırasında hata oluştu.",
        detail: error instanceof Error ? error.message : "unknown",
      },
      { status: 500 }
    );
  }
}
