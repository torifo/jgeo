import { Component } from 'react'
import { Notice } from './bits.jsx'

// 版が入れ替わって古いファイルを読めないときなどに、真っ白にせず読み直しを促す
export default class Guard extends Component {
  state = { broken: false }
  static getDerivedStateFromError() { return { broken: true } }
  render() {
    if (!this.state.broken) return this.props.children
    return <Notice title="画面を出せませんでした"><p>ページを読み直してください。</p><button type="button" className="btn blue" onClick={() => location.reload()}>読み直す</button></Notice>
  }
}
