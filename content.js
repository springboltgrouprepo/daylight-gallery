// Everything a visitor reads, and every image and video on the walls, is listed here.
// The dashboard saves changes on top of these defaults.
//
// Media for a wall piece:  image: 'a/file.jpg'
//                          video: 'a/file.mp4'  or an HLS stream, such as Bunny Stream's
//                          'https://vz-xxxx.b-cdn.net/<video id>/playlist.m3u8'
// To sell a piece:         price: 120, buy: 'https://buy.stripe.com/...' (a Stripe Payment Link)

export const site = {
  style: 'modern',
  name: 'Daylight',
  tagline: 'A gallery in five rooms, each named for an hour of light.',
};

export const rooms = {
  at: { name: 'First Light', blurb: 'The entrance hall. Two poured canvases face each other beneath a hanging drawing in gold.' },
  hn: { name: 'High Noon', blurb: 'Large paintings at full strength.' },
  ls: { name: 'Long Shadow', blurb: 'Sculpture in low morning sun, and two photographs.' },
  bh: { name: 'Blue Hour', blurb: 'Three films in a darkened room.' },
  ag: { name: 'Afterglow', blurb: 'The gallery store. Prints, ceramics, books and a lamp.' },
};

export const order = ['r1', 'a1', 'a2', 'h3', 'h4', 'h1', 'h2', 'h5', 's1', 's2', 's3', 's4', 's5', 's6', 'o3', 'o4', 'o2', 'o1', 'f1', 'f2', 'f3', 'k3', 'k2', 'k1', 'k4', 'l1', 'l2'];

export const pieces = {
  r1: { type: 'Sculpture', title: 'Three Orbits', medium: 'Gilded steel, suspended', size: '460 cm across', image: 'a/p_r1.jpg', text: 'Three rings hang from the skylights on wires too fine to notice. From the door they read as a drawing. Walk underneath and the drawing keeps changing its mind.' },
  a1: { type: 'Painting', title: 'Pour, Morning', medium: 'Acrylic on unprimed canvas', size: '300 × 450 cm', image: 'a/a1.jpg', text: 'Thinned paint was tipped down the canvas and left to find its own way. Where two pours meet, they make a third color that nobody mixed.' },
  a2: { type: 'Painting', title: 'Pour, Evening', medium: 'Acrylic on unprimed canvas', size: '300 × 450 cm', image: 'a/a2.jpg', text: 'The companion to the canvas opposite. Fewer colors, warmer, and slower to dry, so the edges had longer to wander.' },
  h1: { type: 'Painting', title: 'Weather Over Wheat', medium: 'Oil on canvas', size: '540 × 270 cm', image: 'a/h1.jpg', text: 'More than five thousand strokes follow one current across the canvas. Stand close and it is only direction. Step back and it turns into a field with a storm coming in from the left.' },
  h2: { type: 'Painting', title: 'Noon, Stacked', medium: 'Oil on canvas', size: '270 × 270 cm', image: 'a/h2.jpg', text: 'Yellow, a breath of white, then orange. The bands were brushed in thin layers until each one seemed to sit slightly in front of the wall.' },
  h3: { type: 'Painting', title: 'Quarter Turns', medium: 'Acrylic on canvas', size: '270 × 270 cm', image: 'a/h3.jpg', text: 'Sixteen squares, one shape, turned by chance. Your eye will try to finish the circles. Very few of them can be finished.' },
  h4: { type: 'Painting', title: 'One Breath', medium: 'Ink on paper, mounted', size: '210 × 280 cm', image: 'a/h4.jpg', text: 'One long stroke, one short one, and one that crosses it out. The brush runs dry near the end and the painting lets you see it.' },
  h5: { type: 'Painting', title: 'Deep Water, Bright Edge', medium: 'Enamel on panel', size: '210 × 280 cm', image: 'a/h5.jpg', text: 'Wet enamel, tilted by hand. The ochre was the last color in and it went exactly where it liked.' },
  l1: { type: 'Photograph', title: 'Sixteen Steps', medium: 'Pigment print', size: '160 × 200 cm', image: 'a/l1.jpg', text: 'A white stair, a red wall and about four minutes of the right sun.' },
  l2: { type: 'Photograph', title: 'Colonnade with Orange Box', medium: 'Pigment print', size: '300 × 200 cm', image: 'a/l2.jpg', text: 'The columns are strict. The shadow is not. The box was already there.' },
  k1: { type: 'Sculpture', title: 'Unhurried Knot', medium: 'Patinated bronze', size: '180 cm across', image: 'a/p_k1.jpg', text: 'A single tube that passes over and under itself three times and arrives back where it began. There is no end to find.' },
  k2: { type: 'Sculpture', title: 'Listener', medium: 'Carved marble', size: '190 cm high', image: 'a/p_k2.jpg', text: 'Two openings run through the stone. Move around it and they frame, in turn, the window, the bronze and whoever else is in the room.' },
  k3: { type: 'Sculpture', title: 'Turning Page', medium: 'Thirty-four oak boards', size: '260 × 300 cm', image: 'a/p_k3.jpg', text: 'Each board is turned a few degrees from the last. From one end it is a wall. From the other it is almost not there.' },
  k4: { type: 'Sculpture', title: 'One-Sided Mirror', medium: 'Polished steel', size: '150 cm across', image: 'a/p_k4.jpg', text: 'A band with a half twist has only one side. This one is polished, so the room appears in it, bent and continuous.' },
  f1: { type: 'Film', title: 'Tide Table', medium: 'Film, silent, looped', size: '11 seconds', image: 'a/f1.jpg', video: 'a/f1.mp4', text: 'Open water at the end of the day. The horizon stays put and everything under it moves.' },
  f2: { type: 'Film', title: 'Big Buck Bunny', medium: 'Animated film with sound, a test clip', size: '1 minute', image: 'a/bbb.jpg', video: 'a/bbb.mp4', text: 'A test clip with sound, so you can hear how a film plays when it’s opened.\n\nBig Buck Bunny is an open film by the Blender Foundation, shared under a Creative Commons Attribution license. Swap it for your own upload or a Bunny Stream link from the dashboard.' },
  f3: { type: 'Film', title: 'Murmuration', medium: 'Film, silent, looped', size: '11 seconds', image: 'a/f3.jpg', video: 'a/f3.mp4', text: 'Nine thousand marks, each following a simple rule, none of them leading.' },
  s1: { type: 'Print', title: 'Two Suns', medium: 'Risograph print, framed in oak', size: '90 × 120 cm', image: 'a/s1.jpg', price: 240, text: 'Two overlapping inks and a third color for free. Printed on heavy uncoated paper.' },
  s2: { type: 'Print', title: 'Contour', medium: 'Screenprint, framed in oak', size: '90 × 120 cm', image: 'a/s2.jpg', price: 260, text: 'A hundred and fifty lines that never touch. It hums a little if you look for too long.' },
  s3: { type: 'Print', title: 'Weft', medium: 'Woven panel, framed in oak', size: '90 × 120 cm', image: 'a/s3.jpg', price: 420, text: 'Blocks of dyed wool in fourteen rows, woven flat and framed without glass.' },
  s4: { type: 'Print', title: 'Horizon Line', medium: 'Risograph print, framed in oak', size: '90 × 120 cm', image: 'a/s4.jpg', price: 240, text: 'Half sea, half sky, one straight cut.' },
  s5: { type: 'Print', title: 'Last Swim', medium: 'Pigment print, framed in oak', size: '90 × 120 cm', image: 'a/s5.jpg', price: 260, text: 'Three brushed bands: deep water, shallow water, sand.' },
  s6: { type: 'Print', title: 'Rose Agate', medium: 'Pigment print, framed in oak', size: '90 × 120 cm', image: 'a/s6.jpg', price: 260, text: 'The softer cousin of the enamel panel in the painting room.' },
  o1: { type: 'Object', title: 'Table Vases, Set of Three', medium: 'Stoneware', size: 'Tallest 46 cm', image: 'a/p_o1.jpg', price: 185, text: 'Rust, chalk and mustard. Made to be moved around until they look right, then moved again.' },
  o2: { type: 'Object', title: 'Nesting Bowls', medium: 'Glazed stoneware', size: '41 cm across', image: 'a/p_o2.jpg', price: 95, text: 'A deep blue bowl with a chalk white one inside it. Both are safe for food.' },
  o3: { type: 'Object', title: 'Daylight: The Catalogue', medium: 'Three clothbound volumes', size: '30 × 38 cm', image: 'a/p_o3.jpg', price: 120, text: 'Every room, every work, and a good deal of white space.' },
  o4: { type: 'Object', title: 'Afterglow Lamp', medium: 'Opal glass and black steel', size: '40 cm high', image: 'a/p_o4.jpg', price: 310, text: 'A low, warm light for a table at the end of the day.' },
};
