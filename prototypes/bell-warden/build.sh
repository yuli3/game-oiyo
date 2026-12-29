cd "$(dirname "$0")" && mkdir -p out && npx esbuild src/main.js --bundle --minify --format=iife --target=es2022 --loader:.bin=binary --loader:.mp3=binary --loader:.jpg=dataurl --outfile=out/app.js --log-level=error && python3 - <<'P'
a=open('out/app.js').read().replace('</script','<\\/script');h=open('page.html').read().replace('/*APP*/',a);open('out/index.html','w').write(h);print(len(h)//1024,'KB')
P
