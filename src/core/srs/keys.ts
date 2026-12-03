/** Legacy opening IDs remain bare; lesson review items use an explicit namespace. */
export type LessonSrsKey = `lesson:${string}`;

const openingPattern = /^[a-z-]{1,40}$/;
const lessonIdPattern = /^[a-z0-9-]{1,40}$/;
const lessonPattern = /^lesson:[a-z0-9-]{1,40}$/;

export function isOpeningSrsKey(key: string) {
  return openingPattern.test(key);
}

export function isLessonSrsKey(key: string): key is LessonSrsKey {
  return lessonPattern.test(key);
}

export function isValidSrsKey(key: string) {
  return isOpeningSrsKey(key) || isLessonSrsKey(key);
}

export function lessonSrsKey(reviewItemId: string): LessonSrsKey {
  if (!lessonIdPattern.test(reviewItemId)) throw Error("Invalid lesson review item ID: " + reviewItemId);
  return `lesson:${reviewItemId}`;
}

export function openingSrsEntries<T>(records: Record<string, T>): [string, T][] {
  return Object.entries(records).filter(([key]) => isOpeningSrsKey(key));
}
