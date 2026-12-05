const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;

const MARKS = {
  house: (ctx, r, k, colors) => {
    ctx.save();
    ctx.translate(r.x * k, r.z * k);
    ctx.rotate(-r.rot);
    ctx.fillStyle = hex(r.roofColor);
    ctx.fillRect((-r.width / 2) * k, (-r.depth / 2) * k, r.width * k, r.depth * k);
    ctx.restore();
  },
  tower: (ctx, r, k, colors) => {
    ctx.fillStyle = hex(colors.towerRoof);
    ctx.beginPath();
    ctx.arc(0, 0, 11 * k + 1, 0, Math.PI * 2);
    ctx.fill();
  },
  tree: (ctx, r, k) => {
    ctx.fillStyle = 'rgba(70, 140, 80, 0.8)';
    ctx.fillRect(r.x * k - 1, r.z * k - 1, 2, 2);
  },
  island: (ctx, r, k) => {
    ctx.strokeStyle = 'rgba(200, 230, 210, 0.55)';
    ctx.beginPath();
    ctx.arc(r.x * k, r.z * k, 14 * r.scale * k, 0, Math.PI * 2);
    ctx.stroke();
  },
};

export function createMinimap(canvas, layout, config) {
  const ctx = canvas.getContext('2d');
  const size = canvas.width;
  const center = size / 2;
  const k = (center - 8) / config.world.hardLimit;
  const { colors, world } = config;

  const background = document.createElement('canvas');
  background.width = background.height = size;
  const bg = background.getContext('2d');
  bg.translate(center, center);
  bg.fillStyle = hex(colors.jadeDark);
  bg.beginPath();
  bg.arc(0, 0, center, 0, Math.PI * 2);
  bg.fill();
  bg.fillStyle = 'rgba(141, 131, 120, 0.55)';
  bg.beginPath();
  bg.arc(0, 0, world.cobbleRadius * k, 0, Math.PI * 2);
  bg.fill();
  const soft = (world.half - world.softMargin) * k;
  bg.strokeStyle = 'rgba(127, 255, 212, 0.35)';
  bg.setLineDash([3, 3]);
  bg.strokeRect(-soft, -soft, soft * 2, soft * 2);
  bg.setLineDash([]);
  for (const record of layout) MARKS[record.kind]?.(bg, record, k, colors);
  bg.fillStyle = hex(colors.jadeGlow);
  bg.font = 'bold 11px Georgia, serif';
  bg.textAlign = 'center';
  bg.textBaseline = 'middle';
  for (const [label, x, y] of [['N', 0, -1], ['E', 1, 0], ['S', 0, 1], ['W', -1, 0]]) {
    bg.fillText(label, x * (center - 8), y * (center - 8));
  }

  return {
    draw(flight, rings, next) {
      ctx.clearRect(0, 0, size, size);
      ctx.drawImage(background, 0, 0);
      ctx.save();
      ctx.translate(center, center);
      for (const ring of rings) {
        if (ring.collected) continue;
        const isNext = ring === next;
        ctx.fillStyle = isNext ? hex(colors.ringNext) : hex(colors.ring);
        ctx.beginPath();
        ctx.arc(ring.position.x * k, ring.position.z * k, isNext ? 4.5 : 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.translate(flight.position.x * k, flight.position.z * k);
      ctx.rotate(-flight.yaw);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = hex(colors.jade);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, -7);
      ctx.lineTo(5, 6);
      ctx.lineTo(0, 3);
      ctx.lineTo(-5, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    },
  };
}
