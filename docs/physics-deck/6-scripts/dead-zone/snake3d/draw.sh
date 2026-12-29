# Draws slides 30 to 32's three pictures (see ../RUN.md, step 7): bash draw.sh "&lit=1&men=161616,161616"
export NODE_PATH=$(npm root -g)
E="tone=${TONE:-L}&rings=30&land=34&nb=15&meas=16.15,-8.74,27.3&cam=-13.584,18.610,-21.628&look=-2.601,11.860,-13.959&fov=33.76&nolab=1&w=3328&h=1240&ldir=0.22,-1&trot=2.18&pry=3.14159"
F="tone=${TONE:-L}&rings=20&nb=10&cam=22.235,5.994,-12.636&look=13.816,4.220,-0.350&fov=44.90&nolab=1&w=3328&h=1240&ldir=-0.36,-1&trot=-2.54&pry=3.14159"
G="tone=${TONE:-L}&rings=30&nb=10&cam=-1.391,6.803,18.446&look=8.915,3.521,8.053&fov=34.88&nolab=1&w=3328&h=1240&ldir=1,0.01&trot=0.78&pry=3.14159"
X="$1"
node shot.cjs /tmp/sE.png "$E$X" & node shot.cjs /tmp/sF.png "$F$X" & node shot.cjs /tmp/sG.png "$G$X" & wait
