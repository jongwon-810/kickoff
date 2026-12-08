import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ConfirmPanel } from './ConfirmPanel'

function setup(props: Partial<Parameters<typeof ConfirmPanel>[0]> = {}) {
  const onConfirm = vi.fn()
  const onCancel = vi.fn()
  render(
    <ConfirmPanel
      title="팀을 삭제할까요?"
      confirmLabel="삭제"
      busy={false}
      onConfirm={onConfirm}
      onCancel={onCancel}
      {...props}
    >
      되돌릴 수 없어요.
    </ConfirmPanel>,
  )
  return { onConfirm, onCancel }
}

describe('확인 패널', () => {
  it('제목과 설명이 접근 가능한 이름과 설명으로 연결된다', () => {
    setup()

    const panel = screen.getByRole('alertdialog', { name: '팀을 삭제할까요?' })
    expect(panel).toHaveAccessibleDescription('되돌릴 수 없어요.')
  })

  it('처음 초점은 취소 버튼에 있다', () => {
    setup()

    expect(screen.getByRole('button', { name: '취소' })).toHaveFocus()
  })

  it('Escape는 취소한다', async () => {
    const { onCancel, onConfirm } = setup()

    await userEvent.keyboard('{Escape}')

    expect(onCancel).toHaveBeenCalledOnce()
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('가운데 팝업이라 뒤 화면을 어둡게 하고, 바깥을 누르면 취소한다', async () => {
    const { onCancel, onConfirm } = setup()
    const dialog = screen.getByRole('alertdialog')
    expect(dialog).toHaveAttribute('aria-modal', 'true')

    await userEvent.click(dialog)
    expect(onCancel).not.toHaveBeenCalled()
    await userEvent.click(dialog.parentElement!)

    expect(dialog.parentElement).toHaveClass('sheet-backdrop')
    expect(onCancel).toHaveBeenCalledOnce()
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('요청 중에는 바깥을 눌러도 닫지 않는다', async () => {
    const { onCancel } = setup({ busy: true })

    await userEvent.click(screen.getByRole('alertdialog').parentElement!)

    expect(onCancel).not.toHaveBeenCalled()
  })

  it('확인할 내용(summary)은 설명과 별개의 상자에 보인다', () => {
    setup({ summary: '12월 13일 (일) 17:00' })

    expect(screen.getByText('12월 13일 (일) 17:00')).toHaveClass('confirm-summary')
    expect(screen.getByRole('alertdialog')).toHaveAccessibleDescription('되돌릴 수 없어요.')
  })

  it('확인을 누르면 확인한다', async () => {
    const { onConfirm } = setup()

    await userEvent.click(screen.getByRole('button', { name: '삭제' }))

    expect(onConfirm).toHaveBeenCalledOnce()
  })

  it('요청 중에는 확인할 수 없다', () => {
    setup({ busy: true })

    expect(screen.getByRole('button', { name: '삭제' })).toBeDisabled()
  })

  it('오류가 있으면 알린다', () => {
    setup({ error: new Error('이미 처리됐어요.') })

    expect(screen.getByRole('alert')).toHaveTextContent('이미 처리됐어요.')
  })

  it('확인 버튼은 기본으로 경고 모양이고, primary면 일반 모양이다', () => {
    const { unmount } = render(
      <ConfirmPanel title="삭제할까요?" confirmLabel="삭제" busy={false} onConfirm={vi.fn()} onCancel={vi.fn()} />,
    )
    expect(screen.getByRole('button', { name: '삭제' })).toHaveClass('danger')
    unmount()

    render(
      <ConfirmPanel
        title="수락할까요?"
        confirmLabel="수락"
        tone="primary"
        busy={false}
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    )
    expect(screen.getByRole('button', { name: '수락' })).not.toHaveClass('danger')
  })

  it('확인 버튼 모양은 tone으로 정한다', () => {
    const { unmount } = render(
      <ConfirmPanel title="t" confirmLabel="확인" busy={false} onConfirm={() => {}} onCancel={() => {}} />,
    )
    expect(screen.getByRole('button', { name: '확인' })).toHaveClass('danger')
    unmount()
    for (const tone of ['primary', 'neutral'] as const) {
      const view = render(
        <ConfirmPanel title="t" confirmLabel="확인" tone={tone} busy={false} onConfirm={() => {}} onCancel={() => {}} />,
      )
      expect(screen.getByRole('button', { name: '확인' })).toHaveClass(tone)
      view.unmount()
    }
  })
})
