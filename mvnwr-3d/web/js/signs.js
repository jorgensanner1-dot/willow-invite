// Small pictures used on the map, drawn here so they are sharp on every screen: place pins, road shields, the stem under
// unit names and the "you are here" dot.

// Simple line drawings on a 24 x 24 grid.
export const ICON = {
  visitor_center: 'M4 20V10l8-6 8 6v10M9.5 20v-6h5v6M4 20h16',
  trailhead: 'M6 21V4M6 5h11l2.5 2.75L17 10.5H6M6 13.5h-1',
  entrance: 'M12 21V4M5 6.5h11.5l2.5 2.5-2.5 2.5H5z',
  boat_launch: 'M3 14.5h18l-2.8 4.5H5.8zM12 14V4M12 5.5l5.5 6H12M3 21.6c1.5 0 1.5-.9 3-.9s1.5.9 3 .9 1.5-.9 3-.9 1.5.9 3 .9 1.5-.9 3-.9 1.5.9 3 .9',
  overlook: 'M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12zM12 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6z',
  fishing: 'M3.5 12c3-4.6 8.4-5.6 12.4-1.6L20.5 7v10l-4.6-3.4C11.9 17.6 6.5 16.6 3.5 12zM8 11.2v.1',
  historic: 'M4 20.5h16M5.5 17.5h13M6.5 17.5v-7M10.2 17.5v-7M13.8 17.5v-7M17.5 17.5v-7M4.5 10.5h15L12 4.5z',
  restroom: 'M8 4.5v.1M8 8v12M5.5 13h5M16 4.5v.1M16 8v12M13 13h6',
  kiosk: 'M5 4.5h14v9H5zM8 13.5V21M16 13.5V21M8 8h8M8 10.7h5',
  picnic: 'M4 9h16M6.5 9 4 19.5M17.5 9 20 19.5M3 14h18',
  park: 'M12 21v-6M12 3.5 6.5 10h2.8L5 15h14l-4.3-5h2.8z',
  nature: 'M5.5 18.5C5 9 10.5 4.5 19.5 4.5c.4 9.5-4.5 14.5-14 14zM5.5 18.5 13.5 10.5',
  natural: 'M3 19 9.3 7.5l4.2 7 2.4-3.6L21 19z',
  landmark: 'M12 4l2.3 5.1 5.5.6-4.1 3.7 1.2 5.5L12 16.1l-4.9 2.8 1.2-5.5L4.2 9.7l5.5-.6z',
  town: 'M4 20V9.5l5-3.5 5 3.5V20M14 20v-7.5h6V20M7.5 12h3M7.5 15.5h3M3 20h18',
  unit: 'M4 6.5 9.5 4l5 2.5L20 4v13.5L14.5 20l-5-2.5L4 20zM9.5 4v13.5M14.5 6.5V20',
  trail: 'M6.5 20.5c0-4 9-3.5 9-8s-7-3.5-7-8',
  statepark: 'M12 21v-5M12 3 7.5 9h2.4L6 14h12l-3.9-5h2.4zM4 21h16',
  national: 'M3.5 19 9 9l3.3 5.6L15 10.5l5.5 8.5zM8 4.5h8',
  refuge: 'M3.5 13.5c3-.6 4.5-5.5 8.5-5.5 3 0 4 1.8 4.3 3.5L21 13l-4.9 1.5c-.8 3-3.3 4.5-7.1 4.5H4.5L8 15.8M13 10.9v.1',
  lot: 'M8.5 20V4.5h5a4.3 4.3 0 0 1 0 8.6h-5',
  camp: 'M12 5 3.5 19.5h17zM12 12l-3 7.5h6z',
  play: 'M5 20 9 5M9 5h9.5M18.5 5v15M12 5v8.5M16 5v8.5M10.5 13.5h7M4 20h16',
  playbig: 'M5 20 9 5M9 5h9.5M18.5 5v15M12 5v8.5M16 5v8.5M10.5 13.5h7M4 20h16',
  drink: 'M12 4c3 4.2 5.2 6.8 5.2 10a5.2 5.2 0 0 1-10.4 0c0-3.2 2.2-5.8 5.2-10z',
  beach: 'M3 18.5c2 0 2-1.5 4-1.5s2 1.5 4 1.5 2-1.5 4-1.5 2 1.5 4 1.5M12 13.5V6M5.5 9.5C7 6.5 9.3 5 12 5s5 1.5 6.5 4.5z',
  owner: 'M4 19V8l8-4 8 4v11M4 19h16M9 19v-6h6v6',
  'my-note': 'M5 4.5h14v11l-4.5 4.5H5zM19 15.5h-4.5V20M8.5 9h7M8.5 12.5h4',
  'my-star': 'M12 4l2.3 5.1 5.5.6-4.1 3.7 1.2 5.5L12 16.1l-4.9 2.8 1.2-5.5L4.2 9.7l5.5-.6z',
  'my-view': 'M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12zM12 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6z',
  'my-bird': 'M4 11.5c2.5-.5 3.5-5 7-5 2.6 0 3.6 1.6 3.9 3.2L20 11l-4.7 1.6c-.6 3.4-3.2 5.4-7.3 5.4H4.5L8 14.5M12.2 9.4v.1M9.5 18v2.5M12.5 17.2v3.3',
  'my-leaf': 'M5.5 18.5C5 9 10.5 4.5 19.5 4.5c.4 9.5-4.5 14.5-14 14zM5.5 18.5 13.5 10.5',
  'my-fish': 'M3.5 12c3-4.6 8.4-5.6 12.4-1.6L20.5 7v10l-4.6-3.4C11.9 17.6 6.5 16.6 3.5 12zM8 11.2v.1',
  'my-camera': 'M3.5 8h4l1.6-2.5h5.8L16.5 8h4v11h-17zM12 10a3.3 3.3 0 1 0 0 6.6 3.3 3.3 0 0 0 0-6.6z',
  'my-flag': 'M6 21V4M6 5h12l-3 3.5 3 3.5H6',
  'my-care': 'M12 4.5 21 19.5H3zM12 10v4.5M12 17v.1',
  water: 'M3 9c2 0 2-1.5 4-1.5S9 9 11 9s2-1.5 4-1.5S17 9 19 9s1.5-.5 2-.8M3 14c2 0 2-1.5 4-1.5S9 14 11 14s2-1.5 4-1.5S17 14 19 14s1.5-.5 2-.8M3 19c2 0 2-1.5 4-1.5S9 19 11 19s2-1.5 4-1.5S17 19 19 19s1.5-.5 2-.8',
};

const HERE = '#B4401F';
const PIN = {
  visitor_center: '#7A3E2C', trailhead: '#4D6B3C', entrance: '#7A3E2C', boat_launch: '#3F6676', overlook: '#4D6B3C', fishing: '#3F6676', historic: '#5A3F33',
  ...Object.fromEntries(Object.keys(ICON).filter(k => k.startsWith('my-')).map(k => [k, '#7B2D8E'])),      // the person's own notes
  drink: '#3F6676', beach: '#3F6676', statepark: '#3F6B2F', national: '#6B4A2A', refuge: '#2F6B63', lot: '#4D6B8A', camp: '#7A5A2C', play: '#A07C4A', playbig: '#C06C1F',
  restroom: '#5E554A', kiosk: '#4D6B3C', picnic: '#4D6B3C', park: '#56663F', nature: '#56663F', natural: '#56663F', landmark: '#5A3F33',
};

/** `C` is the set of colours of the map. Signs that are there already are drawn anew. */
export function addSigns(map, C) {
  const k = Math.min(4, Math.max(2, Math.ceil(window.devicePixelRatio || 1)));
  const draw = (id, w, h, paint, options) => {
    const c = document.createElement('canvas');
    c.width = w * k;
    c.height = h * k;
    const g = c.getContext('2d');
    g.scale(k, k);
    paint(g);
    const picture = g.getImageData(0, 0, c.width, c.height);
    if (map.hasImage(id)) map.updateImage(id, picture);
    else map.addImage(id, picture, { pixelRatio: k, ...options });
  };

  for (const [kind, color] of Object.entries(PIN)) {
    draw('pin-' + kind, 28, 38, g => pin(g, color, ICON[kind]));
  }
  draw('pin-here', 28, 38, g => pin(g, HERE, null));

  // stem under a unit name: a thin line that ends in a dot on the ground
  draw('stem', 9, 26, g => {
    g.strokeStyle = C.halo;
    g.lineWidth = 3.4;
    line(g, 4.5, 1, 4.5, 21);
    g.strokeStyle = C.refugeText;
    g.lineWidth = 1.3;
    line(g, 4.5, 1, 4.5, 21);
    g.beginPath();
    g.arc(4.5, 22, 2.9, 0, 7);
    g.fillStyle = C.refugeText;
    g.fill();
    g.strokeStyle = C.halo;
    g.lineWidth = 1.2;
    g.stroke();
  });

  draw('me-way', 44, 44, g => {                                                      // points up; the map turns it into the direction of travel
    g.beginPath();
    g.moveTo(22, 5);
    g.lineTo(35, 37);
    g.lineTo(22, 30);
    g.lineTo(9, 37);
    g.closePath();
    g.lineJoin = 'round';
    g.strokeStyle = '#FFFFFF';
    g.lineWidth = 6;
    g.shadowColor = 'rgba(40,30,20,.45)';
    g.shadowBlur = 4;
    g.stroke();
    g.shadowBlur = 0;
    g.fillStyle = '#2A6FA8';
    g.fill();
  });
  draw('me', 30, 30, g => {
    g.beginPath();
    g.arc(15, 15, 11, 0, 7);
    g.fillStyle = '#FFFFFF';
    g.shadowColor = 'rgba(40,30,20,.45)';
    g.shadowBlur = 4;
    g.fill();
    g.shadowBlur = 0;
    g.beginPath();
    g.arc(15, 15, 7.6, 0, 7);
    g.fillStyle = '#2A6FA8';
    g.fill();
  });

  // road shields, stretched sideways to fit the number
  const stretch = (w, a, b) => ({ stretchX: [[a * k, b * k]], stretchY: [[8 * k, 9 * k]], content: [5 * k, 3 * k, (w - 5) * k, 15 * k] });
  draw('shield-I', 22, 19, g => {
    box(g, 1, 1, 20, 17, 5);
    g.fillStyle = '#3F5F80';
    g.fill();
    g.save();
    g.clip();
    g.fillStyle = '#A2453B';
    g.fillRect(0, 0, 22, 4.6);
    g.restore();
    g.strokeStyle = '#FBF6EA';
    g.lineWidth = 1.2;
    g.stroke();
  }, stretch(22, 10, 12));
  const plain = (radius, fill, stroke) => g => {
    box(g, 1, 1, 20, 17, radius);
    g.fillStyle = fill;
    g.fill();
    g.strokeStyle = stroke;
    g.lineWidth = 1.1;
    g.stroke();
  };
  draw('shield-US', 22, 19, plain(6, C.sign, C.signLine), stretch(22, 10, 12));
  draw('shield-MN', 22, 19, plain(2.5, C.sign, C.signState), stretch(22, 10, 12));
  draw('shield-CO', 22, 19, plain(2.5, C.signCounty, C.signCountyLine), stretch(22, 10, 12));
}

function pin(g, color, icon) {
  g.shadowColor = 'rgba(40,30,20,.35)';
  g.shadowBlur = 3;
  g.shadowOffsetY = 1;
  g.beginPath();                                  // round head with a point that touches the ground
  g.moveTo(14, 36.5);
  g.bezierCurveTo(12.5, 30, 3, 24.5, 3, 14);
  g.arc(14, 14, 11, Math.PI, 0);
  g.bezierCurveTo(25, 24.5, 15.5, 30, 14, 36.5);
  g.fillStyle = color;
  g.fill();
  g.shadowColor = 'transparent';
  g.strokeStyle = '#FBF6EA';
  g.lineWidth = 1.4;
  g.stroke();
  if (icon) {
    g.save();
    g.translate(5.6, 5.6);
    g.scale(0.7, 0.7);
    g.strokeStyle = '#FFFDF6';
    g.lineWidth = 2.3;
    g.lineCap = g.lineJoin = 'round';
    g.stroke(new Path2D(icon));
    g.restore();
  } else {
    g.beginPath();
    g.arc(14, 14, 4.2, 0, 7);
    g.fillStyle = '#FFFDF6';
    g.fill();
  }
}

function line(g, x0, y0, x1, y1) {
  g.beginPath();
  g.moveTo(x0, y0);
  g.lineTo(x1, y1);
  g.stroke();
}

function box(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);                            // roundRect() does the same, but only from Chrome 99 on
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
