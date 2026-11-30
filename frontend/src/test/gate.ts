/** 테스트가 open()을 부를 때까지 응답을 미룬다. */
export function gate() {
  let open!: () => void
  const opened = new Promise<void>((resolve) => {
    open = resolve
  })
  return { open, opened }
}
