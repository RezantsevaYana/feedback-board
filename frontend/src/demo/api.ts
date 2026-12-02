import { ApiError, type RequestOptions } from '@/api/client'
import type { Category, Post, Project, Status } from '@/api/types'

const categories: Category[] = [
  { id: 1, name: 'Идея', color: 'blue' },
  { id: 2, name: 'Баг', color: 'red' },
  { id: 3, name: 'Улучшение', color: 'green' },
]
const statuses: Status[] = [
  { id: 1, slug: 'new', name: 'Новое', position: 0, color: 'blue' },
  { id: 2, slug: 'planned', name: 'В планах', position: 1, color: 'yellow' },
  { id: 3, slug: 'in-progress', name: 'В работе', position: 2, color: 'orange' },
  { id: 4, slug: 'done', name: 'Готово', position: 3, color: 'green' },
  { id: 5, slug: 'rejected', name: 'Отклонено', position: 4, color: 'pink' },
]
const project: Project = {
  name: 'Feedback Board', slug: 'demo', published: true, visibility: 'public',
  widget_color: null, widget_launcher_text: null, search_indexable: false,
  guests_can_post: true, guests_can_vote: true, categories, statuses, default_status_id: 1,
}
const ideas = [
  ['Уведомления об изменении статуса', 'Хочется получать уведомление, когда команда берёт предложение в работу.', 1, 2],
  ['Поиск по всем предложениям', 'Было бы удобно искать идеи по заголовку и описанию.', 3, 4],
  ['Тёмная тема для вечерней работы', 'Добавьте переключатель темы, чтобы вечером было комфортнее читать доску.', 1, 4],
  ['Экспорт доски в CSV', 'Нужна выгрузка предложений для обсуждения на встречах команды.', 1, 1],
  ['Фильтр по нескольким категориям', 'Хочу одновременно видеть ошибки и улучшения интерфейса.', 3, 3],
  ['На телефоне обрезается длинный заголовок', 'На небольшом экране заголовок карточки сложно прочитать целиком.', 2, 3],
  ['Прикрепление скриншотов к предложениям', 'Со скриншотами будет проще объяснять, где возникла проблема.', 1, 4],
  ['Еженедельный дайджест для команды', 'Собирайте самые популярные идеи за неделю в одном письме.', 1, 2],
  ['Сохранение выбранных фильтров', 'После возвращения на доску хочется видеть прежние настройки.', 3, 1],
  ['Горячие клавиши для разбора предложений', 'Переход между карточками с клавиатуры ускорит работу команды.', 3, 2],
  ['Не закрывать форму при случайном нажатии', 'Если текст уже введён, показывайте подтверждение закрытия.', 2, 1],
  ['Объединение похожих предложений', 'Позвольте объединять дубликаты с сохранением голосов.', 1, 1],
  ['Автоматически принимать все предложения', 'Пусть любые идеи сразу попадают в работу без проверки команды.', 1, 5],
] as const
const posts: Post[] = ideas.map(([title, description, category, status], i) => ({
  id: i + 1, title, description, category: categories.find(c => c.id === category)!,
  status: statuses.find(s => s.id === status)!, author_name: ['Анна', 'Михаил', 'Мария', 'Алексей'][i % 4]!,
  likes_count: 38 - i * 2, dislikes_count: i % 3, my_vote: null,
  team_comment: status === 4 ? 'Спасибо за предложение! Уже доступно в последнем обновлении.' : null,
  attachments: [], attachments_count: 0, priority: 'medium', is_hidden: false,
  created_at: new Date(Date.now() - i * 86400000).toISOString(), status_changed_at: null,
}))

// This module is loaded only by the explicit demo build. No requests reach a server.
export async function demoRequest<T>(path: string, opts: RequestOptions): Promise<T> {
  const method = opts.method ?? 'GET'
  const body = (opts.body ?? {}) as Record<string, unknown>
  const query = opts.query ?? {}
  const result = () => {
    if (path === '/admin/me') throw new ApiError(401, 'Демо открыто в режиме посетителя.')
    if (/^\/public\/projects\/[^/]+$/.test(path)) return { data: project }
    if (path.endsWith('/leaderboard')) {
      const names = [...new Set(posts.map(p => p.author_name))]
      return { data: names.map(name => ({ key: String(name), name, me: false,
        value: posts.filter(p => p.author_name === name).reduce((sum, p) => sum + (query.metric === 'support' ? p.likes_count - p.dislikes_count : 1), 0),
      })).sort((a, b) => b.value - a.value).map((entry, i) => ({ ...entry, place: i + 1 })), meta: query }
    }
    if (path.endsWith('/weekly-winners')) return {
      data: categories.map((category, position) => ({ category: { ...category, position }, post: posts.filter(p => p.category?.id === category.id && p.status.slug !== 'rejected').sort((a, b) => b.likes_count - a.likes_count)[0] ?? null })),
      meta: { week_start: new Date(Date.now() - 6 * 86400000).toISOString(), week_end: new Date().toISOString() },
    }
    const vote = path.match(/^\/public\/posts\/(\d+)\/vote$/)
    if (vote) {
      const post = posts.find(p => p.id === Number(vote[1]))
      if (!post) throw new ApiError(404, 'Предложение не найдено.')
      if (post.my_vote === 'like') post.likes_count--
      if (post.my_vote === 'dislike') post.dislikes_count--
      post.my_vote = method === 'DELETE' ? null : body.value === 'dislike' ? 'dislike' : 'like'
      if (post.my_vote === 'like') post.likes_count++
      if (post.my_vote === 'dislike') post.dislikes_count++
      return { data: post }
    }
    const list = path.match(/^\/public\/projects\/[^/]+\/posts(?:\/(\d+))?$/)
    if (list) {
      if (list[1]) {
        const post = posts.find(p => p.id === Number(list[1]))
        if (!post) throw new ApiError(404, 'Предложение не найдено.')
        return { data: post }
      }
      if (method === 'POST' && opts.body instanceof FormData) {
        const form = opts.body
        const title = String(form.get('title') ?? '').trim()
        if (!title) throw new ApiError(422, 'Введите заголовок.', { title: ['Введите заголовок.'] })
        const attachments = form.getAll('attachments[]').filter((file): file is File => file instanceof File && file.size > 0)
        const post: Post = {
          id: Math.max(...posts.map(p => p.id)) + 1, title, description: String(form.get('description') ?? ''),
          author_name: String(form.get('author_name') || 'Гость'), category: categories.find(c => c.id === Number(form.get('category_id'))) ?? null,
          status: statuses[0]!, likes_count: 0, dislikes_count: 0, my_vote: null, team_comment: null,
          attachments: attachments.map((file, id) => ({ id, url: URL.createObjectURL(file), original_name: file.name })),
          attachments_count: attachments.length, created_at: new Date().toISOString(), status_changed_at: null,
        }
        posts.unshift(post)
        return { data: post }
      }
      const matches = (value: string | number, filter: unknown) => !filter || String(filter).split(',').includes(String(value))
      const filtered = posts.filter(p => matches(p.category?.id ?? 'none', query.category) && matches(p.status.id, query.status_id)
        && `${p.title} ${p.description}`.toLowerCase().includes(String(query.q ?? '').toLowerCase()))
      filtered.sort((a, b) => query.sort === 'top' ? (b.likes_count - b.dislikes_count) - (a.likes_count - a.dislikes_count) : b.created_at.localeCompare(a.created_at))
      if (query.new_first) filtered.sort((a, b) => Number(b.status.slug === 'new') - Number(a.status.slug === 'new'))
      const page = Math.max(1, Number(query.page) || 1)
      const perPage = Math.max(1, Number(query.per_page) || 20)
      return { data: filtered.slice((page - 1) * perPage, page * perPage),
        meta: { current_page: page, last_page: Math.max(1, Math.ceil(filtered.length / perPage)), per_page: perPage, total: filtered.length },
        new_count: filtered.filter(p => p.status.slug === 'new').length }
    }
    throw new ApiError(403, 'В демо доступны просмотр доски, фильтры, голоса и новые предложения. Вход, настройки и отправка писем работают в полной версии.')
  }
  // Match HTTP responses: callers must not mutate the in-memory source through returned objects.
  return structuredClone(result()) as T
}
