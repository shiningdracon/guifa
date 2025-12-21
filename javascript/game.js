
$(document).ready(function () {
  startCheckFlash();
});

function launchGame() {
    // Setup click handlers on all of our menu items
    $("a.btn").click(function(args) {
        // Map from the ID of the button to a function - look in blitz, lobby
        // and game
        var func = game[this.id];
        var ref = this.getAttribute('ref');
        var guid = this.getAttribute('guid');
        if (func) {
          func(ref ? ref : guid);
        } else {
          alert("No handler for " + this.id);
        }
    });

    // IE wants an href on every <a> tag, or it won't give you hover styles
    $("a.btn").each(function(index) {
        $(this).attr({'href' : '#'});
    });


  // Start refreshing the page as soon as we are loaded
  game.refreshBoard();

}

var game = {
  // The constants that match each piece color
  GREEN: 0,
  YELLOW: 1,
  BLUE: 2,
  BROWN: 3,

  // Player's name
  greenName: "",
  yellowName: "",
  blueName: "",
  brownName: "",

  // Player's time
  greenTime: 0,
  yellowTime: 0,
  blueTime: 0,
  brownTime: 0,

  // If did init
  initialized: false,

  // The constants that match the game states (active/complete)
  ACTIVE: 3,
  COMPLETE: 4,

  // The list of moves that were sent from the server
  moveList: [],
  oldListLength: 0,

  // How often we redraw the timers, in milliseconds
  TIMER_UPDATE_INTERVAL: 5000,

  // Whose turn it is (BLUE = 0, BROWN = 1) or null if the game is over
  whoseTurn: null,

  // The color of the currently logged in user (BLUE=0, BROWN=1, or null if
  // the user is a spectator (not a participant)
  color: null,

  // The status of the game (active or complete)
  status: null,

  // The victor (if status == COMPLETE, then 0=draw, 1 = creator won, 2 =
  // opponent won)
  victor: null,

  // If true, the user can make a move (it's his turn, and he hasn't made his
  // move yet)
  canMove: false,

  // The timestamp of when the user started his move, otherwise null (if it's
  // not his move or he isn't a participant)
  moveStart: null,

  // The timer we use to trigger an update from the server for the game state
  refreshGameTimer: null,

  // This is a hack - when the user does a pawn promotion, we need to save
  // off the pending move to give him a chance to select what piece he wants
  // before sending it to the server, so we put it here.
  pendingMove: null,

  getPlayerNameByColor: function(color) {
    switch (color) {
      case game.GREEN:
        return game.greenName;
      case game.YELLOW:
        return game.yellowName;
      case game.BLUE:
        return game.blueName;
      case game.BROWN:
        return game.brownName;
      default:
        return "error";
    }
  },

  refreshBoard: function () {
    var response = {
      "ret": "error",
    };
    var history_game = game_history.find((elem) => elem["guid"] == game.guid);
    if (history_game) {
      var data = {
        "guid": history_game["guid"],
        "player1_name": history_game["player1_name"],
        "player2_name": history_game["player2_name"],
        "player3_name": history_game["player3_name"],
        "player4_name": history_game["player4_name"],
        "player1_time": history_game["player1_time"],
        "player2_time": history_game["player2_time"],
        "player3_time": history_game["player3_time"],
        "player4_time": history_game["player4_time"],
        "creator_color": history_game["player1_color"],
        "user_color": history_game["player1_color"],
        "game_type": history_game["game_type"],
        "is_participant": 0,
        "status": history_game["status"],
        "victor": history_game["victor"],
        "whose_turn": history_game["current_turn"],
        "game_data": history_game["game_data"].split(","),
      };
      response["data"] = data;
      response["ret"] = "ok";
    }
    game.updateGameDisplay(response);
  },

  // Handle a game update from the server - update our game state, then
  // update the ui.
  updateGameDisplay: function(response) {
    $(".busy").hide();
    if (response.ret == "notlogin") {
      alert("You are not logged in.");
      return;
    }
    var data = response.data;
    game.oldListLength = game.moveList.length;
    game.moveList = game.moveList.concat(data.game_data);
    game.status = data.status;
    game.victor = data.victor;
    game.creator_color = data.creator_color;
    game.game_type = data.game_type;


    if (game.status == game.ACTIVE) {
      game.whoseTurn = data.whose_turn;
    } else {
      delete game.whoseTurn;
    }

    if (!game.initialized) {
      //setStartFrom(game.whoseTurn);
      game.initialized = true;
    }

    // Get the player names
    var playerNameArray = new Array(4);
    playerNameArray[0] = data.player1_name;
    playerNameArray[1] = data.player2_name;
    playerNameArray[2] = data.player3_name;
    playerNameArray[3] = data.player4_name;
    game.greenName  = playerNameArray[(4-data.creator_color)%4];
    game.yellowName = playerNameArray[(5-data.creator_color)%4];
    game.blueName   = playerNameArray[(6-data.creator_color)%4];
    game.brownName  = playerNameArray[(7-data.creator_color)%4];

    // Get the player times
    var playerTimeArray = new Array(4);
    playerTimeArray[0] = parseInt(data.player1_time);
    playerTimeArray[1] = parseInt(data.player2_time);
    playerTimeArray[2] = parseInt(data.player3_time);
    playerTimeArray[3] = parseInt(data.player4_time);
    game.greenTime = playerTimeArray[(4-data.creator_color)%4];
    game.yellowTime = playerTimeArray[(5-data.creator_color)%4];
    game.blueTime = playerTimeArray[(6-data.creator_color)%4];
    game.brownTime = playerTimeArray[(7-data.creator_color)%4];

    // Update the board with the latest moves
    game.updateBoard();

    // Update the header with time elapsed, etc - also refreshes our internal
    // variables
    game.updateHeader();
  },



  // returns the last move that was sent
  getLastMove: function() {
    if (game.moveList.length == 0) {
      return "";
    } else {
      return game.moveList[game.moveList.length-1];
    }
  },

  // Renders the board based on the latest move list
  updateBoard: function() {
    // Figure out our current board situation (caps = white)
    // (first char is lower left corner of board)
    //game.chess = new Chess();
    game.applyMoveList(game.moveList);

  },

  // Applies a set of moves to the board
  applyMoveList: function(moveList) {
    // Walk the list, ignoring entries that are things like offered draws.
    var moveStr = "";
    var start = 0;
    var needmove = false;
    jQuery.each(moveList, function(index, move) {
      if (index < game.oldListLength) {
        start += move.length;
        moveStr += move;
      } else if (index >= game.oldListLength && move.charAt(0) >= '0' && move.charAt(0) <= '3') {
        moveStr += move;
        needmove = true;
      }
    });
    if (needmove) {
      clientMove(0, moveStr);
    }
  },

  // Tell the server about our latest move
  sendMoveToServer: function(move) {
    // We're sending a move to the server, so our turn is over
  },

  updateHeader: function() {
    // Updates the header display when changes happen (game ends, etc)
    game.updateStatusDisplay();

    // Figure out if we can move
    if (game.color != null && game.status == game.ACTIVE) {
      var our_turn = false;
      if (game.game_type == 1) {
        if (game.whoseTurn == game.color || (game.whoseTurn + 2) % 4 == game.color) {
          our_turn = true;
        }
      } else {
        if (game.whoseTurn == game.color) {
          our_turn = true;
        }
      }
      if (our_turn) {
        // This is this user's turn - tell them
        if (!game.canMove) {
          // It's now our turn (it wasn't before) so start the timer
          game.canMove = true;
          if (game.whoseTurn == 0) {
            setControllable(true, false, false, false);
          } else if (game.whoseTurn == 1) {
            setControllable(false, true, false, false);
          } else if (game.whoseTurn == 2) {
            setControllable(false, false, true, false);
          } else if (game.whoseTurn == 3) {
            setControllable(false, false, false, true);
          }
          // Mark what time our move started
          game.moveStart = new Date().getTime();
        }
      } else {
        setControllable(false, false, false, false);
        delete game.moveStart;
      }
    } else {
      game.canMove = false;
    }

    // Wait for who
    $('#otherPlayer').text(game.getPlayerNameByColor(game.whoseTurn));
    $('#Player1').text(game.greenName);
    $('#Player2').text(game.yellowName);
    $('#Player3').text(game.blueName);
    $('#Player4').text(game.brownName);
    var date1 = new Date(game.greenTime * 1000);
    $('#Player1_time').text(date1.getUTCHours().toString().padStart(2, '0') + ":" + date1.getUTCMinutes().toString().padStart(2, '0') + ":" + date1.getUTCSeconds().toString().padStart(2, '0'));
    date1 = new Date(game.yellowTime * 1000);
    $('#Player2_time').text(date1.getUTCHours().toString().padStart(2, '0') + ":" + date1.getUTCMinutes().toString().padStart(2, '0') + ":" + date1.getUTCSeconds().toString().padStart(2, '0'));
    date1 = new Date(game.blueTime * 1000);
    $('#Player3_time').text(date1.getUTCHours().toString().padStart(2, '0') + ":" + date1.getUTCMinutes().toString().padStart(2, '0') + ":" + date1.getUTCSeconds().toString().padStart(2, '0'));
    date1 = new Date(game.brownTime * 1000);
    $('#Player4_time').text(date1.getUTCHours().toString().padStart(2, '0') + ":" + date1.getUTCMinutes().toString().padStart(2, '0') + ":" + date1.getUTCSeconds().toString().padStart(2, '0'));
    date1 = new Date( (game.greenTime + game.blueTime) * 1000 );
    $('#Team1_time').text(date1.getUTCHours().toString().padStart(2, '0') + ":" + date1.getUTCMinutes().toString().padStart(2, '0') + ":" + date1.getUTCSeconds().toString().padStart(2, '0'));
    date1 = new Date( (game.yellowTime + game.brownTime) * 1000 );
    $('#Team2_time').text(date1.getUTCHours().toString().padStart(2, '0') + ":" + date1.getUTCMinutes().toString().padStart(2, '0') + ":" + date1.getUTCSeconds().toString().padStart(2, '0'));

    $('.title').hide();
    $('.statusTop').show();
    $('.statusBottom').show();

  },

  updateStatusDisplay: function() {
    // Update the various turn indicators
    if (game.status != game.ACTIVE) {
        // Game is over, hide everything, show end game display
      $('.yourTurn').hide();
      $('.waitingForOpponent').hide();

      // Figure out why the game ended - either through resignation, a draw,
      // a timeout, or checkmate
      if (game.victor == 0) {
        var result = "平局结束";
      } else {
        if (game.victor == 1) {
          var winningColor = game.creator_color;
        } else {
          var winningColor = (game.creator_color + 1) % 4;
        }

        if (game.color != null) {
          // Participant is viewing
          var result = (winningColor == game.color || winningColor == (game.color + 2) % 4 ) ?
            "胜利" : "失败"
        } else {
          // Spectator is viewing
          var result = (winningColor == game.BLUE || winningColor == game.GREEN) ?
              "第一队胜利！" : "第二队胜利！";
        }

        if (game.getLastMove() == "resign") {
          result += " (" +
            ((winningColor == game.BLUE || winningColor == game.GREEN) ? "第二队" : "第一队") +
            " 认输)";
        }
      }
      $('.gameOver').text(result);
      $('.gameOver').show();

    } else {
      if (game.color != null) {
        var our_turn = false;
        if (game.game_type == 1) {
          if (game.whoseTurn == game.color || (game.whoseTurn + 2) % 4 == game.color) {
            our_turn = true;
          }
        } else {
          if (game.whoseTurn == game.color) {
            our_turn = true;
          }
        }
        if (our_turn) {
          $('.waitingForOpponent').hide();
          $('.yourTurn').show();
          window.focus();
          //alert("Your trun");
        } else {
          $('.waitingForOpponent').show();
          $('.yourTurn').hide();
        }
      }
    }
  },

  resign: function() {
    game.sendMoveToServer("resign");
  },

  resignGame: function() {
    if (game.canMove) {
      if (confirm("你真的要认输吗？")) {
        // Make sure the user can still move - events may have been processed
        // while we were blocked on the dialog
        if (game.canMove) {
          game.sendMoveToServer("resign");
        }
      }
    }
  }
};

