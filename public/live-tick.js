/* A clock for StuPanel Live from a computer: browsers slow the clocks of a page that is not in front, not of a worker. */
onmessage = e => { setTimeout(() => postMessage(e.data.id), e.data.ms); };
