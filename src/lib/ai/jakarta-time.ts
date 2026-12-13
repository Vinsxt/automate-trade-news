const jakartaTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Jakarta", dateStyle: "medium", timeStyle: "short", hourCycle: "h23",
});

export const formatJakartaTime = (value: string | number) =>
  `${jakartaTime.format(new Date(value))} WIB`;
