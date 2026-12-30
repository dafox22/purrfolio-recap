// Stands in for mobile/features/recap/saved-story.ts. The app keeps the last story on the phone of
// its owner. A browser can be shared, so the website keeps nothing.
export const saveStory = async (..._story: unknown[]) => {}
export const saveStep = async (_job: string | null, _step: number) => {}
export const peekResumeStep = () => 0
export const takeResumeStep = () => 0
