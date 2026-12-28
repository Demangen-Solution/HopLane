# Coins and the coin shop

A finished trip of 10 minutes to 6 hours earns 10 coins, up to 4 trips a day (migration 022). Live trips with GPS proof earn the same once per trip (migration 007). The database still calls them points.

`/shop` spends them (migration 026). Shirts, caps and mugs start with stock 0, so nobody can order until an admin sets the stock in `/admin`.

- The coins are held when the order is placed. Cancelling or refusing gives the coins and the item back. "Sent" is final.
- One open order per person.
- Riders report the listed trips themselves, so an admin looks at each order first: how many trips, on how many days, how many different journeys. Always the same trip, exactly 4 times a day, deserves a call before anything is sent.
- The delivery address is cleared at once on a cancelled order and 30 days after a sent one.

Starting prices are proposals: shirt 2,500, cap 1,500, mug 1,000 coins. Someone who rides twice every day earns about 600 coins a month.
