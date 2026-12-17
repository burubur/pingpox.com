/** @type {import('next').NextConfig} */
const nextConfig = {
  async redirects() {
    // The old placeholder "Turnamen" page now lives at the schedule list, /jadwal.
    return [{ source: "/tournaments", destination: "/jadwal", permanent: false }];
  },
};

export default nextConfig;
