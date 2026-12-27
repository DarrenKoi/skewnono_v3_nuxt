// The viewer's local date, "YYYY-MM-DD". A page left open past midnight counts
// from the new day.
export const useToday = () => {
  const today = ref(todayStamp())
  let timer: ReturnType<typeof setInterval> | undefined
  onMounted(() => {
    timer = setInterval(() => {
      today.value = todayStamp()
    }, 60_000)
  })
  onBeforeUnmount(() => clearInterval(timer))
  return today
}
