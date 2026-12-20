import { redirect } from 'next/navigation';
import { getClassPage } from '@/lib/class-context';

export default async function ClassIndex({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await getClassPage(id);
  redirect(`/kelas/${id}/forum`);
}
