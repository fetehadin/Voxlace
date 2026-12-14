import { cleanup, render, screen } from '@testing-library/react'
import { Component, Suspense, type ReactNode } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { lazyPage } from './lazyPage'

const reload = vi.fn()

beforeEach(() => {
  sessionStorage.clear()
  reload.mockReset()
  vi.stubGlobal('location', { ...window.location, reload })
})
afterEach(() => vi.unstubAllGlobals())

class Caught extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? <p>Can't open</p> : this.props.children
  }
}

function show(node: ReactNode) {
  render(
    <Caught>
      <Suspense fallback={<p>Loading</p>}>{node}</Suspense>
    </Caught>,
  )
}

test('shows the named page once its file has downloaded, with its own props', async () => {
  const Page = lazyPage(
    async () => ({ Greeting: ({ name }: { name: string }) => <p>Hello {name}</p> }),
    'Greeting',
  )
  show(<Page name="Nezira" />)
  expect(await screen.findByText('Hello Nezira')).toBeInTheDocument()
  expect(reload).not.toHaveBeenCalled()
})

test('a page file that is gone after a deploy reloads the tab once, then shows the error', async () => {
  const gone = (): Promise<{ Page: () => ReactNode }> =>
    Promise.reject(new TypeError('Failed to fetch dynamically imported module'))
  const First = lazyPage(gone, 'Page')
  show(<First />)
  expect(await screen.findByText("Can't open")).toBeInTheDocument()
  expect(reload).toHaveBeenCalledTimes(1)

  // The reload fetched the same missing file again: no second reload, so no loop.
  cleanup()
  const Again = lazyPage(gone, 'Page')
  show(<Again />)
  expect(await screen.findByText("Can't open")).toBeInTheDocument()
  expect(reload).toHaveBeenCalledTimes(1)
})
