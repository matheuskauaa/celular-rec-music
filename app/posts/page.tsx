import { listRemoteCatalogEntries } from '@/lib/posts-store';
import PostsDirectory from '@/components/PostsDirectory';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const metadata = {
  title: 'Posts de Louvor | REC Music',
  description:
    'Lista de todas as sessões e páginas musicais publicadas com player funcional e exportação em HTML.',
};

export default async function PostsPage() {
  const posts = await listRemoteCatalogEntries();
  return <PostsDirectory initialPosts={posts} />;
}
