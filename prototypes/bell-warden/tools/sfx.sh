cd "$(dirname "$0")/.." && mkdir -p sfx assets/sfx
get(){ curl -s -o sfx/$1.mp3 https://assets.mixkit.co/active_storage/sfx/$2/$2-preview.mp3; ffmpeg -v error -y -i sfx/$1.mp3 -af "silenceremove=start_periods=1:start_threshold=-45dB,atrim=0:$3,afade=t=out:st=$(python3 -c "print(round(max(0,$3-0.25),2))"):d=0.25,alimiter=limit=0.9,loudnorm=I=-16:TP=-2" -ar 44100 -ac 1 -b:a 72k assets/sfx/$1.mp3; }
get sw1 1506 0.8 & get sw2 1476 0.8 & get sw3 2792 1 & get hit1 2765 0.9 & get hit2 2794 1.1 & get hit3 2797 1.4 & get flesh 2790 0.8 & wait
get toll 619 4.5 & get slam 1703 2.6 & get fire 1330 9 & get light 1345 1.4 & get snuff 1346 1.6 & get flare 1338 2.4 & get roar 1972 3 & wait
get step 1974 0.9 & get growl 1966 1.3 & get die 2208 1.4 & get dash 1489 0.6 & get hurt 2184 0.8 & get pillar 1562 2 & get heal 2352 1.6 & get boom 1686 3.2 & wait
