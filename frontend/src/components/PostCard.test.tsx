import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { makePost } from '../test/postFixtures'
import { PostCard } from './PostCard'

const renderCard = (post = makePost(), props: { mine?: boolean; showDate?: boolean } = {}) =>
  render(
    <MemoryRouter>
      <PostCard post={post} {...props} />
    </MemoryRouter>,
  )

describe('모집글 카드', () => {
  it('팀과 경기 정보를 한눈에 보여 주고 상세로 이어진다', () => {
    renderCard(makePost({ id: 7, distanceMeters: 1530 }))

    const card = screen.getByRole('link')
    expect(card).toHaveAttribute('href', '/posts/7')
    expect(card).toHaveTextContent('번개FC')
    expect(card).toHaveTextContent('06:00')
    expect(card).toHaveTextContent('– 08:00')
    expect(card).toHaveTextContent('2시간')
    expect(card).toHaveTextContent('서울 마포구 · 중급')
    expect(card).toHaveTextContent('손기정체육공원')
    expect(card).toHaveTextContent('1.5km')
    expect(card).toHaveTextContent('반반')
    expect(card).toHaveTextContent('매너 4.6')
    expect(card).toHaveTextContent('노쇼 1 · 당일 취소 2')
  })

  it('평가가 없는 팀은 점수 대신 안내를 보여 준다', () => {
    renderCard(makePost({ host: { ...makePost().host, mannerScore: null, reviewCount: 0 } }))

    expect(screen.getByRole('link')).toHaveTextContent('매너 평가 전')
  })

  it('기준 위치가 없으면 거리를 보여 주지 않는다', () => {
    renderCard()

    expect(screen.getByRole('link')).not.toHaveTextContent('km')
  })

  it('노쇼와 당일 취소가 없으면 한 칩으로 알리고, 하나라도 있으면 경고로 표시한다', () => {
    const clean = { ...makePost().host, noShowCount: 0, lateCancelCount: 0 }
    const { unmount } = renderCard(makePost({ host: clean }))

    expect(screen.getByText('노쇼·당일 취소 없음')).not.toHaveAttribute('data-warn', 'true')
    unmount()

    renderCard()
    expect(screen.getByText('노쇼 1 · 당일 취소 2')).toHaveAttribute('data-warn', 'true')
  })

  it('내 팀 글에만 우리 팀 칩이 붙는다', () => {
    const { unmount } = renderCard(makePost(), { mine: true })
    expect(screen.getByText('우리 팀')).toBeInTheDocument()
    unmount()

    renderCard()
    expect(screen.queryByText('우리 팀')).not.toBeInTheDocument()
  })

  it('날짜 묶음이 없는 목록에서는 카드에 날짜를 보여 준다', () => {
    const { unmount } = renderCard(makePost(), { showDate: true })
    expect(screen.getByText('12/6 일')).toBeInTheDocument()
    unmount()

    renderCard()
    expect(screen.queryByText('12/6 일')).not.toBeInTheDocument()
  })

  it('팀 이니셜 원은 읽어 주지 않고, 링크 이름은 팀 이름으로 시작한다', () => {
    renderCard()

    expect(screen.getByText('번', { selector: '[aria-hidden="true"]' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /번개FC/ })).toBeInTheDocument()
  })
})
