// The untyped web versions that the shims build on, and the little of react-dom that is used.
declare module 'react-native-web/dist/exports/Text'
declare module 'react-native-web/dist/exports/PanResponder'
declare module 'react-dom' {
  export function createPortal(node: import('react').ReactNode, into: Element): import('react').ReactPortal
}
declare module 'react-dom/client' {
  export function createRoot(into: Element): { render(node: import('react').ReactNode): void; unmount(): void }
}
