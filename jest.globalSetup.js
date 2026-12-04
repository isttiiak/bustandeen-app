// Every test runs on Dhaka's clock, whatever the machine's own zone (the web repo pins its frontend tests the
// same way). Set here, before Jest starts its workers, because a zone set inside a test file comes too late for
// `Intl.DateTimeFormat().resolvedOptions().timeZone`, which core reads as the phone's zone (placeClock): CI runs
// in UTC and a Mac on Dhaka time hid the difference (PR 31).
module.exports = () => {
  process.env.TZ = 'Asia/Dhaka';
};
