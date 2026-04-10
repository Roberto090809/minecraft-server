#!/bin/bash
CMD_FILE="/scripts/cmd.txt"
touch $CMD_FILE
echo "" > $CMD_FILE
while true; do
  if [ -s "$CMD_FILE" ]; then
    CMD=$(cat $CMD_FILE)
    echo "" > $CMD_FILE
    echo "$CMD"
  fi
  sleep 0.5
done
