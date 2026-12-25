#!/usr/bin/env bash
# Switch the domain in generator/site.json, site-next/ metadata (canonical,
# og:url, og:image, sitemap.xml, robots.txt) and deploy/Caddyfile.site-next.
set -euo pipefail

if [[ $# -ne 1 ]]; then
	echo "usage: $0 <domain>   (example: $0 ufo.example.com)" >&2
	exit 2
fi

domain="${1#https://}"
domain="${domain#http://}"
domain="${domain%/}"

if [[ ! "$domain" =~ ^[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?)+$ ]]; then
	echo "invalid domain: $domain" >&2
	exit 2
fi

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
site_json="$root/generator/site.json"
old_domain="$(sed -n 's/^[[:space:]]*"domain"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$site_json" | head -n 1)"

if [[ -z "$old_domain" ]]; then
	echo "generator/site.json: domain field not found, aborting" >&2
	exit 1
elif [[ "$old_domain" == "$domain" ]]; then
	echo "site-next/: domain already ${domain}, nothing to replace" >&2
else
	old_pattern="${old_domain//./\\.}"
	if grep -rIl -- "https://${old_domain}" "$root/site-next" >/dev/null 2>&1; then
		while IFS= read -r file; do
			sed -i "s|https://${old_pattern}|https://${domain}|g" "$file"
		done < <(grep -rIl -- "https://${old_domain}" "$root/site-next")
	else
		echo "site-next/: https://${old_domain} not found, nothing to replace" >&2
	fi

	caddy_next="$root/deploy/Caddyfile.site-next"
	if grep -q "^${old_pattern} {" "$caddy_next"; then
		sed -i "s|^${old_pattern} {|${domain} {|" "$caddy_next"
	else
		echo "deploy/Caddyfile.site-next: ${old_domain} block not found, nothing to replace" >&2
	fi

	sed -i "s|^\([[:space:]]*\"domain\"[[:space:]]*:[[:space:]]*\"\)[^\"]*\(\".*\)$|\1${domain}\2|" "$site_json"
fi

echo "domain set to ${domain}"
