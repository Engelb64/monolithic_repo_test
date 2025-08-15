export default "Use `/ducktective [command]`" +
  "\n Commands:" +
  "\n - help (list, h, l) - show this message" +
  "\n - get (fetch, g, f) - get data by user/expense" +
  "\n Try `/ducktective get user@email.domain` or `/ducktective get expense-id-uuid-v4`" +
  "\n `/ducktective get user@email.domain` - get user data, allows using these params:" +
  "\n - `expand=org,user,cards,events,policy,rules,fields,forms` - add corresponding data to the response" +
  "\n - `logs` or `logs=users,cards` - add truncated API error logs for the user in listed services" +
  "\n - `status=400` - filter logs by >= status, default is 500" +
  "\n - `time=30m` or `time=12h` or `time=3d` - timeframe for logs and events, 12h by default" +
  "\n `/ducktective get expense-id-uuid-v4` - get expense data, allows using these params:" +
  "\n - `expand=org,user,cards,events,policy,rules,fields,forms` - add corresponding data to the response" +
  "\n - `logs` or `logs=users,cards` - add truncated API error logs for the user in listed services (`expand=user,..` required)" +
  "\n - `status=400` - filter logs by >= status, default is 500" +
  "\n - `time=30m` or `time=12h` or `time=3d` - timeframe for logs and events, 12h by default";
