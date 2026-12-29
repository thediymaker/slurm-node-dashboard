export const dynamic = 'force-dynamic';

import { NextResponse } from "next/server";
import { getSession } from "@/auth";
import { fetchSlurmData } from "@/lib/slurm-api";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string[] }> }
) {
  const { id } = await params;
  const { data, error, status } = await fetchSlurmData(`/node/${id[0]}`, {
    revalidate: 0
  });

  if (error) {
    return NextResponse.json({ error }, { status });
  }

  return NextResponse.json(data);
}

// Changes the node with the dashboard's own Slurm token, so admins only
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string[] }> }
) {
  if (!(await getSession().catch(() => null))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id } = await params;
    const body = await req.json();
    const requestBody = {
      state: `${body.state}`,
      reason: `${body.reason}`,
    };

    const { data, error, status } = await fetchSlurmData(`/node/${id[0]}`, {
      method: 'POST',
      body: requestBody,
      revalidate: 0
    });

    if (error) {
      throw new Error(`HTTP error! status: ${status}`);
    }

    return NextResponse.json(data);
  } catch (err) {
    console.error("Error updating node state:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update node state" },
      { status: 500 }
    );
  }
}
