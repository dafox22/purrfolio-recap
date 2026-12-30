import { getVisit } from '../visit'

// There is no app to open on a computer: the store pop up says how to get it.
export const openPurrfolio = async () => getVisit()?.onStore()
