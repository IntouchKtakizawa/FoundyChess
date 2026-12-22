import { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { SourcePicker, type Tab } from '@/components/imports/SourcePicker'
import { Button, Notice, ProgressBar, Tabs } from '@/components/ui'

function ImportSources() {
  const [value, setValue] = useState<Tab>('lichess')
  return <SourcePicker compact panelId="import-panel" value={value} onChange={setValue} />
}

it('keeps one import source in the tab order and wraps keyboard focus', () => {
  render(<ImportSources />)
  const tabs = screen.getAllByRole('tab')
  expect(tabs.filter((tab) => tab.tabIndex === 0)).toEqual([tabs[0]])
  fireEvent.keyDown(tabs[0]!, { key: 'ArrowLeft' })
  expect(tabs[3]).toHaveFocus()
  expect(tabs[3]).toHaveAttribute('aria-selected', 'true')
  fireEvent.keyDown(tabs[3]!, { key: 'ArrowRight' })
  expect(tabs[0]).toHaveFocus()
  expect(tabs.filter((tab) => tab.tabIndex === 0)).toEqual([tabs[0]])
})

it('supports the Home and End keys in report tabs', () => {
  function Reports() {
    const [value, setValue] = useState('overview')
    return <Tabs label="Report" value={value} options={[{ label: 'Overview', value: 'overview' }, { label: 'Openings', value: 'openings' }]} onChange={setValue} />
  }
  render(<Reports />)
  const tabs = screen.getAllByRole('tab')
  fireEvent.keyDown(tabs[0]!, { key: 'End' })
  expect(tabs[1]).toHaveFocus()
  expect(tabs[1]).toHaveAttribute('aria-selected', 'true')
  fireEvent.keyDown(tabs[1]!, { key: 'Home' })
  expect(tabs[0]).toHaveFocus()
})

it('announces busy actions, bounded progress and validation failures', () => {
  render(
    <>
      <Button busy>Import</Button>
      <ProgressBar label="Import progress" value={1.01} />
      <Notice tone="error">Invalid position</Notice>
    </>,
  )
  expect(screen.getByRole('button')).toBeDisabled()
  expect(screen.getByRole('button')).toHaveAttribute('aria-busy', 'true')
  expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100')
  expect(screen.getByRole('alert')).toHaveTextContent('Invalid position')
})
