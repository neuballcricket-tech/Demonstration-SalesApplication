// Imported by main.tsx so it is always in the initial chunk, whichever page opens first.
//
// React Aria counts Enter or Space on a native button as a virtual click and then waits for every running transition
// on the page before it moves focus. Its count listens for `transitioncancel` once per element, so an interrupted
// transition of several properties (e.g. the mouse passing over a `transition-colors` button) leaves the rest counted
// for good, and focus is lost when a Modal closes. Reporting each cancelled property as ended keeps the count right.
document.addEventListener('transitioncancel', (e) => {
  e.target?.dispatchEvent(new TransitionEvent('transitionend', { propertyName: e.propertyName, bubbles: true }))
})
