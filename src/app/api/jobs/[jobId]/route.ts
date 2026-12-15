import { NextResponse } from 'next/server';
import { getJob } from '@/lib/jobs/job-manager';

export async function GET(
  _req: Request,
  context: { params: Promise<{ jobId: string }> }
) {
  const { jobId } = await context.params;
  const job = getJob(jobId);
  if (!job) {
    return NextResponse.json({ error: 'Trabajo no encontrado' }, { status: 404 });
  }
  return NextResponse.json({ job });
}
