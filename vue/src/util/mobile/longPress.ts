let lastLongPressAt = 0
export const markLongPress = () => { lastLongPressAt = Date.now() }
export const wasLongPressedRecently = (windowMs = 600) => Date.now() - lastLongPressAt < windowMs
