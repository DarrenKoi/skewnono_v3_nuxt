import { joinApiPath } from '~/utils/apiPath'

export type BoardCategory = 'issue' | 'info'

export const BOARD_CATEGORIES: { value: BoardCategory, label: string }[] = [
  { value: 'issue', label: '불편·건의' },
  { value: 'info', label: '정보 공유' }
]

export interface BoardPost {
  id: string
  author_name: string
  author_dept: string | null
  by_admin: boolean
  category: BoardCategory
  title: string
  body: string
  /** Who hid it, or null for a public post. Only that side can show it again. */
  private_by: 'author' | 'admin' | null
  created_at: string
  updated_at: string | null
  like_count: number
  comment_count: number
  liked: boolean
  mine: boolean
  can_delete: boolean
  can_toggle_private: boolean
}

/** A post as its own page reads it. The list leaves the pictures out. */
export interface BoardPostDetail extends BoardPost {
  images: string[]
}

export interface BoardComment {
  id: string
  images: string[]
  author_name: string
  author_dept: string | null
  by_admin: boolean
  body: string
  created_at: string
  mine: boolean
  can_delete: boolean
}

export interface BoardDraft {
  category: BoardCategory
  title: string
  body: string
  /** Ids from addImage, in the order they are shown. */
  images: string[]
}

export const useBoardApi = () => {
  const base = joinApiPath(useRuntimeConfig().public.apiBase, '/board')
  const post = (id: string) => `${base}/posts/${encodeURIComponent(id)}`

  return {
    fetchPosts: () => $fetch<{ posts: BoardPost[], can_write: boolean }>(`${base}/posts`),
    fetchPost: (id: string) =>
      $fetch<{ post: BoardPostDetail, comments: BoardComment[], can_write: boolean }>(post(id)),
    createPost: (draft: BoardDraft & { private: boolean }) =>
      $fetch<{ id: string }>(`${base}/posts`, { method: 'POST', body: draft }),
    updatePost: (id: string, draft: BoardDraft) =>
      $fetch<{ id: string }>(post(id), { method: 'PATCH', body: draft }),
    deletePost: (id: string) => $fetch(post(id), { method: 'DELETE' }),
    setPrivate: (id: string, isPrivate: boolean) =>
      $fetch(`${post(id)}/private`, { method: 'PUT', body: { private: isPrivate } }),
    setLike: (id: string, liked: boolean) =>
      $fetch(`${post(id)}/like`, { method: liked ? 'PUT' : 'DELETE' }),
    addComment: (id: string, comment: { body: string, images: string[] }) =>
      $fetch(`${post(id)}/comments`, { method: 'POST', body: comment }),
    deleteComment: (id: string) =>
      $fetch(`${base}/comments/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    addImage: (data: string) =>
      $fetch<{ id: string }>(`${base}/images`, { method: 'POST', body: { data } }),
    imageUrl: (id: string) => `${base}/images/${encodeURIComponent(id)}`
  }
}

/** The server's own Korean sentence when it sent one. */
export const boardErrorMessage = (error: unknown): string => {
  const sent = (error as { data?: { error?: { message?: string } } } | null)?.data?.error?.message
  return sent && /[가-힣]/.test(sent) ? sent : '요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.'
}
