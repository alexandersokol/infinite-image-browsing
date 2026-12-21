import type { AIChatMessage } from '@/api'

export const buildAiTagMessages = (prompt: string, tagNames: string[]): AIChatMessage[] => {
  const availableTags = tagNames.join(', ')
  const systemMessage = `You are a professional AI assistant responsible for analyzing Stable Diffusion prompts and categorizing them into appropriate tags.

Your task is:
1. Analyze the given prompt
2. Find all relevant tags from the provided tag list
3. Return only the matching tag names, separated by commas
4. If no tags match, return an empty string
5. Tag matching should be based on semantic similarity and thematic relevance

Available tags: ${availableTags}

Please return only tag names, do not include any other content.`
  return [
    { role: 'system', content: systemMessage },
    { role: 'user', content: `Please analyze this prompt and return matching tags: ${prompt}` }
  ]
}

export const pickTagsFromAiReply = <T extends { id: number | string; name: string }>(
  reply: string,
  allTags: T[],
  existingIds: Set<T['id']>
): { matched: T[]; toAdd: T[] } => {
  const names = reply.trim().split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)
  if (!names.length) return { matched: [], toAdd: [] }
  const matched = allTags.filter((tag) => {
    const n = tag.name.toLowerCase()
    return names.some((m) => n === m || n.includes(m) || m.includes(n))
  })
  return { matched, toAdd: matched.filter((tag) => !existingIds.has(tag.id)) }
}
