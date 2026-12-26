// 街角の写真の部品は大きい（約 1MB）ので、別のファイルに分けて読む
export const loadStreet = () => import('./Street.jsx')
