import type { Metadata } from 'next'
import Link from 'next/link'
import { cache } from 'react'

import { BrandMark } from '@/components/Branding'
import { DiscoverPostCard } from '@/components/DiscoverPostCard'
import { EyeOffIcon } from '@/components/icons'
import { PostCard } from '@/components/PostCard'
import { ProductionCredit } from '@/components/ProductionCredit'
import { ToastHost } from '@/components/ToastHost'
import { getCurrentUser } from '@/lib/auth'
import { getPostById } from '@/lib/posts'
import { getSiteSettings } from '@/lib/settings'

// Shared post permalinks live at /p/<id>. The page renders for anyone —
// signed-out readers get the anonymous visibility constraint inside
// getPostById, signed-in viewers get canReadPosts (so a followers-only post
// still resolves for its audience). React cache shares the fetch between
// generateMetadata and the page render.
const findPost = cache(async (id: string) => {
  const postId = Number(id)
  if (!Number.isInteger(postId) || postId <= 0) return null
  return getPostById(postId, await getCurrentUser())
})

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>
}): Promise<Metadata> {
  const { id } = await params
  const [post, settings] = await Promise.all([findPost(id), getSiteSettings()])
  // Keep metadata generic when the post isn't shareable — same rule as the
  // profile page, so a deleted/private post leaks nothing through the tags.
  if (!post) return { title: { absolute: settings.metaTitle } }

  // Repost permalinks describe the embedded original — that's the content a
  // recipient actually sees in the card.
  const source = post.sharedPost ?? post
  const content = source.content?.replace(/\s+/g, ' ').trim() ?? null
  const description = content
    ? content.length > 160
      ? `${content.slice(0, 157)}…`
      : content
    : `Post by ${post.authorName} (@${post.authorUsername}) on ${settings.appName}.`
  // Title leads with the post's own text so the card reads like the post;
  // media-only posts fall back to the author's identity.
  const title = content
    ? content.length > 80
      ? `${content.slice(0, 77)}…`
      : content
    : `${post.authorName} (@${post.authorUsername})`
  // Card image mirrors the card selection below — a video post unfurls
  // with its stream thumbnail, a photo post with its first photo, and
  // anything else falls back to the site-wide OG image.
  const image =
    source.video?.thumbnailUrl ??
    ('imageUrls' in source ? source.imageUrls[0] : undefined) ??
    ('images' in source ? source.images[0]?.url : undefined) ??
    settings.ogImageUrl

  return {
    title,
    description,
    alternates: { canonical: `/p/${post.id}` },
    openGraph: {
      type: 'article',
      siteName: settings.appName,
      title,
      description,
      images: image ? [{ url: image }] : undefined,
      publishedTime: post.createdAt,
      // article:author wants an absolute profile URL — Next emits the
      // string verbatim, so build it off the configured app URL.
      authors: [
        `${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/@${post.authorUsername}`,
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: image ? [image] : undefined,
    },
  }
}

export default async function PostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [post, viewer, settings] = await Promise.all([
    findPost(id),
    getCurrentUser(),
    getSiteSettings(),
  ])

  return (
    <main className="animate-page-in">
      <div className="mx-auto w-full max-w-3xl pb-[max(4rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-[max(1.5rem,env(safe-area-inset-top))]">
        <div className="flex items-center justify-between gap-3">
          <Link href="/home" className="flex w-fit items-center gap-2.5">
            <BrandMark size="sm" />
          </Link>
          {viewer ? (
            <Link href="/home" className="btn-primary rounded-full px-4 py-2 text-xs font-semibold">
              Go to Profile
            </Link>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                href="/login"
                className="glass rounded-full px-4 py-2 text-xs font-semibold text-neutral-700 transition-colors hover:text-neutral-900"
              >
                Log in
              </Link>
              <Link
                href="/register"
                className="btn-primary rounded-full px-4 py-2 text-xs font-semibold"
              >
                Sign up
              </Link>
            </div>
          )}
        </div>

        <div className="mt-6">
          {post ? (
            // Card shape follows the content like Discover: video → reel
            // player, images → media-first card, text → pull-quote. Reposts
            // keep the standard card — the public card set has no
            // share-card variant, so the embed only renders there.
            post.sharedPost ? (
              <PostCard post={post} isPublicPage bleed={false} />
            ) : (
              <DiscoverPostCard post={post} />
            )
          ) : (
            <div className="glass flex flex-col items-center gap-2 rounded-3xl p-8 text-center">
              <EyeOffIcon className="h-6 w-6 text-neutral-400" />
              <p className="text-sm font-semibold">This post isn&apos;t available</p>
              <p className="text-xs text-neutral-500">
                It may have been deleted, or it&apos;s only visible to a limited audience.
              </p>
            </div>
          )}
        </div>

        {!viewer && (
          <p className="mt-8 text-center text-xs text-neutral-400">
            <Link
              href="/register"
              className="font-medium text-accent-700/80 hover:text-accent-700 hover:underline"
            >
              Create your own profile
            </Link>{' '}
            on {settings.appName}
          </p>
        )}
        <ProductionCredit className="mt-8" />
      </div>

      {/* Copy-link confirmations from the share sheet — the host only lives
          in the app layout, so public pages mount their own. */}
      <ToastHost />
    </main>
  )
}
