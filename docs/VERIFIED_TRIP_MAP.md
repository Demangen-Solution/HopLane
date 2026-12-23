# Verified active-trip map

The authenticated active-trip page uses MapLibre on web and Android/iOS
development builds. It plots the verified current target, the passenger's
fresh consented foreground GPS fix (removed immediately when disabled or
stale), and actual vehicle fixes returned by the verified trip API. Bus
markers turn gray when service or GPS is stale; movement stops at the last
reported point. A fresh increasing bus sample animates for about 400 ms
between two actual fixes. There is no extrapolation and no road/path geometry.

The bundled local style has no sources, tiles or remote map requests. It
shows geographic points against a blank background, not street navigation.
The position overview remains the fallback if the renderer cannot load.
The legend identifies marker colors and the fit button recenters the view.
Map data is not uploaded to a tile provider by our code.

A licensed or otherwise explicitly approved public HTTPS map style can be
configured at build time with **both** environment values
`EXPO_PUBLIC_MAP_STYLE_URL` and `EXPO_PUBLIC_MAP_STYLE_APPROVED=true`; the
default is blank and false. Use a provider whose terms, attribution, data
retention and viewport privacy are acceptable for this application. A map
provider may learn requested map tile/viewport locations; no provider should
be enabled without that review. Do not put credentials or query-string keys
in the URL, and do not expose server secrets via EXPO_PUBLIC variables. The
style reverts to local while the active trip service is not fresh. A licensed
basemap does not imply road routing or exact navigation directions. No
provider was selected or contacted for this feature, and there is no tile
prefetch or bulk download. Ordered stop geometry and road routing remain
separate future integrations.

Targeted marker/model tests include no-provider behavior, consent/freshness,
actual point-only GeoJSON, movement between real samples, and offline/stale
markers. Native hardware rendering, configured external provider behavior and
physical GPS navigation require device/production validation.
