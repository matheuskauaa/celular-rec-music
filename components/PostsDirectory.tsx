'use client';

import { useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import {
  Play,
  Download,
  Trash2,
  Calendar,
  ListMusic,
  ArrowLeft,
} from 'lucide-react';
import {
  WorshipSession,
  formatTime,
  computeRelativeDateLabel,
} from '@/lib/worship-data';
import { generateStandaloneWorshipHtml } from '@/lib/html-generator';
import { useGlobalPlayer } from './GlobalPlayerProvider';

const emptySubscribe = () => () => {};

interface PostsDirectoryProps {
  initialPosts: WorshipSession[];
}

export default function PostsDirectory({ initialPosts }: PostsDirectoryProps) {
  const { playSession } = useGlobalPlayer();
  const [posts, setPosts] = useState<WorshipSession[]>(initialPosts);
  const [deletingSlug, setDeletingSlug] = useState<string | null>(null);
  const todayMidnightTs = useSyncExternalStore(
    emptySubscribe,
    () => {
      const d = new Date();
      return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    },
    () => null
  );

  const handleDownloadPostHtml = (post: WorshipSession) => {
    const origin = window.location.origin;
    const abs = (u: string) => (u.startsWith('/') ? `${origin}${u}` : u);
    const html = generateStandaloneWorshipHtml(post, {
      audioSrcOverride: abs(post.audioSrc),
      ministryImgOverride: abs(post.ministry.imageUrl),
      styleImgOverride: abs(post.styleCategory.imageUrl),
      videoThumbOverride: abs(post.videoBroadcast.thumbnailUrl),
    });
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${post.slug}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDelete = async (slug: string) => {
    setDeletingSlug(slug);
    try {
      const res = await fetch(`/api/posts/${encodeURIComponent(slug)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setPosts((prev) => prev.filter((p) => p.slug !== slug));
      }
    } finally {
      setDeletingSlug(null);
    }
  };

  return (
    <div className="min-h-screen bg-surface text-on-surface flex flex-col">
      <header className="sticky top-0 z-40 pt-safe bg-surface/95 backdrop-blur-md border-b border-outline/40">
        <div className="h-14 px-4 max-w-5xl mx-auto flex items-center justify-between gap-3">
          <Link
            href="/"
            className="h-10 px-3 -ml-2 rounded-full flex items-center gap-1.5 text-on-surface hover:bg-surface-container-low text-[13px] font-medium transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Início</span>
          </Link>

          <div className="flex flex-col items-center text-center">
            <span className="font-condensed text-[11px] uppercase tracking-[0.14em] text-secondary font-bold leading-none">
              ACERVO DE SESSÕES
            </span>
            <span className="font-sans text-[13px] font-semibold text-on-surface mt-0.5">
              REC Music Catálogo
            </span>
          </div>

          <div className="w-16" aria-hidden="true" />
        </div>
      </header>

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 py-6 pb-40">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div>
            <p className="font-condensed text-[12px] uppercase tracking-[0.14em] text-secondary font-bold">
              POSTS PUBLICADOS
            </p>
            <h1 className="font-display text-[32px] leading-[36px] tracking-wide uppercase text-on-surface mt-1">
              SESSÕES DE LOUVOR
            </h1>
            <p className="font-sans text-[14px] text-on-surface-variant mt-1">
              Todas as sessões e páginas musicais disponíveis no catálogo.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {posts.map((post) => {
            const href = post.href || `/p/${post.slug}`;
            return (
              <article
                key={post.slug}
                className="rounded-2xl bg-white border border-outline/60 p-4 shadow-[0_4px_20px_-8px_rgba(27,24,23,0.06)] flex flex-col justify-between gap-4"
              >
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-condensed uppercase tracking-widest">
                    <span className="text-secondary font-bold">
                      {post.badgeLabel}
                      {post.isExample ? ' · Modelo Exemplo' : ''}
                    </span>
                    <span className="text-on-surface-variant tabular-nums font-semibold">
                      {formatTime(post.defaultDurationSec)}
                    </span>
                  </div>

                  <Link
                    href={href}
                    onClick={() =>
                      playSession(post, { autoplay: true, freshQueue: true })
                    }
                    className="group"
                  >
                    <h2 className="font-display text-[22px] leading-[26px] tracking-wide uppercase text-on-surface group-hover:text-secondary transition-colors">
                      {post.titleParts.map((part, idx) => (
                        <span key={idx}>
                          {idx > 0 && <span className="text-secondary"> + </span>}
                          {part}
                        </span>
                      ))}
                    </h2>
                  </Link>

                  <div className="flex flex-wrap items-center gap-2 text-[12px] text-on-surface-variant">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-secondary" />
                      {post.recordedDate}
                    </span>
                    <span className="text-outline">•</span>
                    <span className="font-medium text-on-surface/80">
                      {todayMidnightTs !== null
                        ? computeRelativeDateLabel(
                            post.recordedIsoDate || post.recordedDate,
                            post.slug,
                            todayMidnightTs
                          ) || post.recordedRelative
                        : post.recordedRelative}
                    </span>
                    <span className="text-outline">•</span>
                    <span className="inline-flex items-center gap-1">
                      <ListMusic className="w-3.5 h-3.5 text-secondary" />
                      {post.tracks.length} {post.tracks.length === 1 ? 'louvor' : 'louvores'}
                    </span>
                    <span className="text-outline">•</span>
                    <span>{post.ministry.name}</span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-outline/40">
                  <Link
                    href={href}
                    onClick={() =>
                      playSession(post, { autoplay: true, freshQueue: true })
                    }
                    className="h-10 px-4 rounded-full bg-secondary text-white font-condensed text-[12px] uppercase tracking-wider font-semibold flex items-center gap-1.5 hover:opacity-95 transition-opacity"
                  >
                    <Play className="w-3.5 h-3.5 fill-white" />
                    <span>Abrir Player</span>
                  </Link>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleDownloadPostHtml(post)}
                      className="h-10 px-3.5 rounded-full bg-surface-container-low border border-outline/60 text-on-surface font-condensed text-[11px] uppercase tracking-wider font-semibold flex items-center gap-1.5 hover:bg-surface-container cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 text-secondary" />
                      <span>HTML</span>
                    </button>

                    {!post.isExample && (
                      <button
                        type="button"
                        onClick={() => handleDelete(post.slug)}
                        disabled={deletingSlug === post.slug}
                        aria-label="Excluir post"
                        className="w-10 h-10 rounded-full flex items-center justify-center text-on-surface-variant hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer disabled:opacity-40"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </main>
    </div>
  );
}
