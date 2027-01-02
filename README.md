# erik-dev.com

An island a day. Each day the page charts a new imaginary island from the date
and inks its map in the browser, in the manner of an old fantasy atlas: vellum,
a brown-ink coast, mountains and woods drawn one by one, rivers, red lettering,
a beacon fire, and a ship and a sea serpent somewhere offshore. Point at the map
to scout the land, or drag across it to measure a journey in leagues.
`#2027-01-02` in the address opens that day's map, and the map is shown by
candlelight when the device is in dark mode.

## The 14 kB rule

The whole page is `index.html`: no build step, no dependencies, nothing else to
fetch. It has to fit in a server's first ten TCP packets, which is about 14,000
bytes once compressed. Check before pushing:

    gzip -9c index.html | wc -c

The lettering is the capitals of Metamorphous (SIL Open Font License, see
`metamorphous-OFL.txt`), subset to about 3 kB and embedded in the page:

    pyftsubset Metamorphous-Regular.ttf --text="ABCDEFGHIJKLMNOPQRSTUVWXYZ’" \
      --flavor=woff2 --layout-features='' --no-hinting --desubroutinize \
      --name-IDs='' --drop-tables+=GDEF,GPOS,GSUB

`icon.svg` is the source of the PNG icons.
