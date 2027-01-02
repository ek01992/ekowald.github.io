# erik-dev.com

An island a day. Each day the page surveys a new imaginary island from the date
and draws its nautical chart in the browser: coastline, shaded relief, contours,
rivers, soundings, place names, rocks, a harbour and a lighthouse that flashes in
the rhythm printed beside it. Point at the chart for a sounding, or drag across
it to measure a course. `#2027-01-02` in the address opens that day's chart, and
the chart switches to a night palette when the device is in dark mode.

## The 14 kB rule

The whole page is `index.html`: no build step, no dependencies, no fonts or
scripts to fetch. It has to fit in a server's first ten TCP packets, which is
about 14,000 bytes once compressed. Check before pushing:

    gzip -9c index.html | wc -c

`icon.svg` is the source of the PNG icons.
